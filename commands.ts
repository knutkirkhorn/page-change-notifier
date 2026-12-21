import {
	REST,
	Routes,
	SlashCommandBuilder,
	type ChatInputCommandInteraction,
} from 'discord.js';
import type {WatchingPages} from './database.ts';
import {getPageContent} from './page.ts';

export const commands = [
	new SlashCommandBuilder()
		.setName('watch')
		.setDescription('Watch a page for changes')
		.addStringOption(option =>
			option
				.setName('url')
				.setDescription('The URL to watch')
				.setRequired(true),
		),
	new SlashCommandBuilder()
		.setName('unwatch')
		.setDescription('Unwatch a page for changes')
		.addStringOption(option =>
			option
				.setName('url')
				.setDescription('The URL to unwatch')
				.setRequired(true),
		),
	new SlashCommandBuilder()
		.setName('watching')
		.setDescription('Get a list of watching pages'),
];

export async function deployCommands(
	token: string,
	clientId: string,
	guildId: string,
) {
	const rest = new REST().setToken(token);
	await rest.put(Routes.applicationGuildCommands(clientId, guildId), {
		body: commands.map(command => command.toJSON()),
	});
	console.log(
		`Successfully reloaded ${commands.length} application (/) commands.`,
	);
}

export async function executeCommand(
	interaction: ChatInputCommandInteraction,
	pages: WatchingPages,
	watchId: string,
) {
	switch (interaction.commandName) {
		case 'watch': {
			const url = interaction.options.getString('url', true);
			await interaction.deferReply();
			const content = await getPageContent(url);
			pages.watch(url, interaction.channelId, content);
			await interaction.editReply(`✅ Started watching \`${url}\`!`);
			break;
		}
		case 'unwatch': {
			const url = interaction.options.getString('url', true);
			await interaction.reply(
				pages.unwatch(url)
					? `✅ Stopped watching \`${url}\`!`
					: `❌ \`${url}\` is not being watched!`,
			);
			break;
		}
		case 'watching': {
			const urls = pages.list().map(page => page.url);
			await interaction.reply(
				urls.length > 0
					? `Watching pages: \n- ${urls.join('\n- ')}`
					: `No pages are being watched. Use the </watch:${watchId}> command to start watching a page for changes!`,
			);
			break;
		}
	}
}
