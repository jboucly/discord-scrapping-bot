import { ITrackerProvider } from '@commands/ad-tracker/interfaces/tracker-provider.interface';
import { Ad } from '@commands/ad-tracker/types/ad.type';
import puppeteer, { sleep } from '@common/clients/puppeteer.client';
import { PuppeteerUtils } from '@common/utils/puppeteer.utils';
import { AdTrackers } from '@common/prisma/generated/client';
import { Logger } from '@common/utils/logger.utils';

export class LbcTrackerProvider implements ITrackerProvider {
	private readonly logger = new Logger('AD TRACKER');

	public async getAds(adTracker: AdTrackers): Promise<Ad[]> {
		const browser = await puppeteer.launch(PuppeteerUtils.getBrowserConfig());
		const page = await browser.newPage();
		// Debug ⤵️
		// PuppeteerUtils.setConsoleEvents(page);

		try {
			await page.setViewport({ width: 1080, height: 1024 });
			await page.goto(adTracker.url, { waitUntil: 'domcontentloaded' });
			await sleep(Math.random() * 2000 + 1000);

			// Load all ads
			await PuppeteerUtils.autoScroll(page);
			await sleep(Math.random() * 2000 + 1000);

			// Each ad card exposes its data mostly through screen-reader texts ("Prix: …", "Située à …")
			const ads: Ad[] = await page.$$eval('[data-qa-id="aditem_container"]', (elements: Element[]) =>
				elements.map((element) => {
					const link = element.querySelector('a[href^="/ad/"]');
					const title = link?.querySelector('span[title]')?.getAttribute('title');
					const img = element.querySelector('picture img');
					const texts = [...element.querySelectorAll('p')].map((p) => p.textContent?.trim() ?? '');
					const price = texts.find((t) => t.startsWith('Prix'))?.match(/[\d\s\u00a0]+€/)?.[0];
					const location = texts.find((t) => t.startsWith('Située à'));

					return {
						url: link ? link.getAttribute('href') : null,
						title: title ? title.replace(/^Voir l’annonce\s*:\s*/, '').trim() : undefined,
						img: img ? (img.getAttribute('src') as string) : undefined,
						price: price ? price.replace(/\s+/g, ' ').trim() : undefined,
						location: location
							? location
									.replace(/^Située à\s*/, '')
									.replace(/\.$/, '')
									.trim()
							: undefined,
						pricePerM2: undefined
					} as Ad;
				})
			);

			await browser.close();
			return ads;
		} catch (error) {
			await browser.close();

			this.logger.error('Error while getting ads for LBC', error);
			return [];
		}
	}
}
