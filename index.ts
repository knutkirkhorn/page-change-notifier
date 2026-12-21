import {setTimeout} from 'node:timers/promises';
import {Database} from 'bun:sqlite';
import {
	Client,
	EmbedBuilder,
	Events,
	GatewayIntentBits,
	MessageFlags,
} from 'discord.js';
import {z} from 'zod';
import {commands, deployCommands, executeCommand} from './commands.ts';
import {WatchingPages} from './database.ts';
import {getPageContent} from './page.ts';

const MILLISECONDS_IN_HOUR = 3_600_000;

// Docker's --env-file preserves the quotes used in older .env files
const setting = z
	.string()
	.transform(value => value.replace(/^(['"])(.*)\1$/, '$2'))
	.pipe(z.string().min(1));

export async function checkPagesForChanges(
	pages: WatchingPages,
	notify: (channelId: string, message: EmbedBuilder) => Promise<void>,
	readPage = getPageContent,
) {
	for (const page of pages.list()) {
		if (
			page.lastChecked !== null &&
			page.lastChecked > Date.now() - MILLISECONDS_IN_HOUR
		)
			continue;

		const message = new EmbedBuilder().addFields({
			name: 'URL',
			value: page.url,
		});
		try {
			const content = await readPage(page.url);
			if (!pages.recordCheck(page.id, content)) continue;
			message.setTitle('Page has changed');
		} catch (error) {
			console.error(`Error getting page content for ${page.url}:`, error);
			pages.recordCheck(page.id);
			message
				.setTitle('Error getting page content')
				.addFields({
					name: 'Error',
					value: error instanceof Error ? error.message : String(error),
				})
				.setColor('Red');
		}
		try {
			await notify(page.channelId, message);
		} catch (error) {
			console.error(`Failed to notify channel ${page.channelId}:`, error);
		}
	}
}

async function dryRun() {
	using database = new Database(':memory:');
	const pages = new WatchingPages(database);
	const url = 'data:text/html,<p>Offline test</p>';
	pages.watch(url, 'test', 'before');
	const content = await getPageContent(url);
	const [page] = pages.list();
	if (
		!content.includes('Offline test') ||
		!pages.recordCheck(page.id, content) ||
		pages.recordCheck(page.id, content)
	)
		throw new Error('Offline change detection failed');
	console.log(
		'Dry run passed. Chromium rendered a test page and SQLite detected one change.',
	);
	console.log(
		'Bundled commands:',
		commands.map(command => '/' + command.toJSON().name).join(', '),
	);
}

async function main() {
	const arguments_ = Bun.argv.slice(2);
	if (arguments_.length === 1 && arguments_[0] === '--dry-run') {
		await dryRun();
		return;
	}
	if (arguments_.length === 1 && arguments_[0] === '--deploy-commands') {
		const config = z
			.object({
				DISCORD_BOT_TOKEN: setting,
				DISCORD_CLIENT_ID: setting,
				DISCORD_GUILD_ID: setting,
			})
			.parse(Bun.env);
		await deployCommands(
			config.DISCORD_BOT_TOKEN,
			config.DISCORD_CLIENT_ID,
			config.DISCORD_GUILD_ID,
		);
		return;
	}
	if (arguments_.length > 0)
		throw new Error(
			'Usage: page-change-notifier [--dry-run | --deploy-commands]',
		);

	const config = z
		.object({
			DISCORD_BOT_TOKEN: setting,
			COMMAND_WATCH_ID: setting,
		})
		.parse(Bun.env);
	const pages = new WatchingPages(new Database('data.db'));
	const client = new Client({intents: [GatewayIntentBits.Guilds]});

	client.once(Events.ClientReady, async readyClient => {
		console.log(`Ready! Logged in as ${readyClient.user.tag}`);
		while (true) {
			await checkPagesForChanges(pages, async (channelId, message) => {
				const channel = await client.channels.fetch(channelId);
				if (!channel?.isSendable()) throw new Error('Channel unavailable');
				await channel.send({embeds: [message]});
			});
			await setTimeout(MILLISECONDS_IN_HOUR);
		}
	});

	client.on(Events.InteractionCreate, async interaction => {
		if (!interaction.isChatInputCommand()) return;
		try {
			await executeCommand(interaction, pages, config.COMMAND_WATCH_ID);
		} catch (error) {
			console.error(error);
			const content = 'There was an error while executing this command!';
			if (interaction.deferred) await interaction.editReply(content);
			else await interaction.reply({content, flags: MessageFlags.Ephemeral});
		}
	});

	await client.login(config.DISCORD_BOT_TOKEN);
}

if (import.meta.main) {
	try {
		await main();
	} catch (error) {
		console.error(error);
		// eslint-disable-next-line unicorn/no-process-exit
		process.exit(1);
	}
}
