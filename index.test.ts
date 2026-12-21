import {Database} from 'bun:sqlite';
import {expect, mock, spyOn, test} from 'bun:test';
import {commands} from './commands.ts';
import {WatchingPages} from './database.ts';
import {checkPagesForChanges} from './index.ts';

const url = 'https://example.com/';
const channelId = '1234567890123456789';

test('bundles the three slash commands for registration', () => {
	expect(commands.map(command => command.toJSON().name)).toEqual([
		'watch',
		'unwatch',
		'watching',
	]);
});

test('reads and updates an existing Knex table without changing Discord IDs', () => {
	using database = new Database(':memory:');
	database.run(`CREATE TABLE watching_pages (
		id integer primary key autoincrement not null,
		url varchar(255), content varchar(255), channel_id varchar(255), last_checked datetime
	)`);
	database.run('INSERT INTO watching_pages VALUES (1, ?, ?, ?, ?)', [
		url,
		'before',
		channelId,
		123,
	]);
	const pages = new WatchingPages(database);
	expect(pages.list()).toEqual([{id: 1, url, channelId, lastChecked: 123}]);
	expect(pages.recordCheck(1, 'after')).toBe(true);
	expect(pages.recordCheck(1, 'after')).toBe(false);
	expect(pages.unwatch(url)).toBe(1);
	expect(pages.list()).toEqual([]);
});

test('skips a page during the first hour after watching it', async () => {
	using database = new Database(':memory:');
	const pages = new WatchingPages(database);
	pages.watch(url, channelId, 'initial');
	const readPage = mock(async () => 'changed');
	const notify = mock(async () => {});
	await checkPagesForChanges(pages, notify, readPage);
	expect(readPage).not.toHaveBeenCalled();
	expect(notify).not.toHaveBeenCalled();
});

test('notifies each subscribed channel once per change', async () => {
	using database = new Database(':memory:');
	const pages = new WatchingPages(database);
	pages.watch(url, channelId, 'before');
	pages.watch(url, 'other', 'before');
	const notified: string[] = [];
	for (let check = 0; check < 2; check++) {
		database.run('UPDATE watching_pages SET last_checked = 0');
		await checkPagesForChanges(
			pages,
			async (id, message) => {
				notified.push(id, message.toJSON().title ?? '');
			},
			async () => 'after',
		);
	}
	expect(notified).toEqual([
		channelId,
		'Page has changed',
		'other',
		'Page has changed',
	]);
});

test('reports a browser error without losing the last known content', async () => {
	using database = new Database(':memory:');
	const pages = new WatchingPages(database);
	pages.watch(url, channelId, 'original');
	database.run('UPDATE watching_pages SET last_checked = NULL');
	using log = spyOn(console, 'error').mockImplementation(() => {});
	const notify = mock(async () => {});
	await checkPagesForChanges(pages, notify, async () => {
		throw new Error('Timed out');
	});
	expect(log).toHaveBeenCalled();
	expect(notify).toHaveBeenCalledWith(
		channelId,
		expect.objectContaining({
			data: expect.objectContaining({title: 'Error getting page content'}),
		}),
	);
	expect(pages.list()[0].lastChecked).toBeGreaterThan(0);
	expect(pages.recordCheck(1, 'original')).toBe(false);
});
