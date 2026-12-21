import puppeteer from 'puppeteer-core';

export async function getPageContent(url: string) {
	const executablePath = Bun.env.PUPPETEER_EXECUTABLE_PATH;
	const browser = await puppeteer.launch({
		...(executablePath ? {executablePath} : {channel: 'chrome'}),
		args: ['--no-sandbox', '--disable-setuid-sandbox'],
	});

	try {
		const page = await browser.newPage();
		await page.goto(url, {waitUntil: 'networkidle0'});
		return await page.content();
	} finally {
		await browser.close();
	}
}
