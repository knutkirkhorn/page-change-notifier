import {Database} from 'bun:sqlite';

export class WatchingPages {
	constructor(private readonly database: Database) {
		database.run(`
			CREATE TABLE IF NOT EXISTS watching_pages (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				url TEXT,
				content TEXT,
				channel_id TEXT,
				last_checked INTEGER
			)
		`);
	}

	watch(url: string, channelId: string, content: string) {
		this.database
			.query(
				'INSERT INTO watching_pages (url, channel_id, content, last_checked) VALUES (?, ?, ?, ?)',
			)
			.run(url, channelId, content, Date.now());
	}

	unwatch(url: string) {
		return this.database
			.query('DELETE FROM watching_pages WHERE url = ?')
			.run(url).changes;
	}

	list() {
		type Page = {
			id: number;
			url: string;
			channelId: string;
			lastChecked: number | null;
		};
		return this.database
			.query<Page, []>(
				'SELECT id, url, channel_id AS channelId, last_checked AS lastChecked FROM watching_pages',
			)
			.all();
	}

	recordCheck(id: number, content?: string) {
		if (content !== undefined) {
			const result = this.database
				.query(
					'UPDATE watching_pages SET content = ?, last_checked = ? WHERE id = ? AND content IS NOT ?',
				)
				.run(content, Date.now(), id, content);
			if (result.changes > 0) return true;
		}

		this.database
			.query('UPDATE watching_pages SET last_checked = ? WHERE id = ?')
			.run(Date.now(), id);
		return false;
	}
}
