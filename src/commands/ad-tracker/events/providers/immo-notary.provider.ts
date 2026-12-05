import { ITrackerProvider } from '@commands/ad-tracker/interfaces/tracker-provider.interface';
import { Ad } from '@commands/ad-tracker/types/ad.type';
import puppeteer, { sleep } from '@common/clients/puppeteer.client';
import { PuppeteerUtils } from '@common/utils/puppeteer.utils';
import { AdTrackers } from '@common/prisma/generated/client';
import { Logger } from '@common/utils/logger.utils';

export class ImmoNotaryProvider implements ITrackerProvider {
	private readonly logger = new Logger('AD TRACKER');

	public async getAds(adTracker: AdTrackers): Promise<Ad[]> {
		const browser = await puppeteer.launch(PuppeteerUtils.getBrowserConfig());
		const page = await browser.newPage();

		try {
			await page.setViewport({ width: 1080, height: 1024 });
			await page.goto(adTracker.url, { waitUntil: 'domcontentloaded' });
			await sleep(Math.random() * 2000 + 1000);

			await PuppeteerUtils.autoScroll(page);
			await sleep(Math.random() * 2000 + 1000);

			// Deny cookies through the DOM: the banner button exists but is not always clickable with the mouse
			await page.evaluate(() =>
				(document.querySelector('#tarteaucitronAllDenied') as HTMLElement | null)?.click()
			);
			await page.waitForSelector('inotr-bloc-annonce', { timeout: 15000 });

			const ads: Ad[] = await page.$$eval('inotr-bloc-annonce', (elements: Element[]) =>
				elements.map((element) => {
					const img = element.querySelector('div[class="container_photo"]')?.querySelector('a img');
					const title = element.querySelector('h2');
					const price = element.querySelector('div[class="valeur"]');
					const location = title?.querySelector('span[class="localisation"]')?.textContent?.trim();

					return {
						url: title?.querySelector('a')?.getAttribute('href'),
						img: img ? img.getAttribute('src') : undefined,
						title: `${title?.querySelector('span[class="type_bien"]')?.textContent}`,
						price: price ? (price.textContent?.trim() as string) : undefined,
						location: location ? location.split('à')[1]?.trimStart() : undefined,
						pricePerM2: undefined
					} as Ad;
				})
			);

			await browser.close();
			return ads;
		} catch (error) {
			await browser.close();

			this.logger.error('Error while getting ads for Immobilier Notaire', error);
			return [];
		}
	}
}
