import { assetUrl } from './assetUrl'

/**
 * Archive plates used across the interface. The files sit in
 * public/assets/images and every licence and source URL is recorded in
 * public/assets/CREDITS.md. Captions are taken from the source descriptions;
 * nothing here is invented.
 */
export type Plate = {
  src: string
  caption: string
  credit: string
}

export const PLATES = {
  gowalia: {
    src: assetUrl('assets/images/gandhi-gowalia-tank-1942.jpg'),
    caption:
      'Gandhi driven to Gowalia Tank Maidan, Bombay, August 1942, where he called on the country to launch the Quit India movement',
    credit: 'Public domain · Wikimedia Commons',
  },
  aicc: {
    src: assetUrl('assets/images/nehru-gandhi-aicc-bombay-1942.jpg'),
    caption:
      'Nehru and Gandhi at the All-India Congress Committee session, Bombay, 8 August 1942, when the Quit India resolution was adopted',
    credit: 'Public domain · Wikimedia Commons',
  },
  teargas: {
    src: assetUrl('assets/images/gowalia-tank-teargas-1942.jpg'),
    caption: 'People teargassed at Gowalia Tank Maidan, Bombay, August 1942',
    credit: 'Public domain · Wikimedia Commons',
  },
  discussion: {
    src: assetUrl('assets/images/quit-india-discussion-nehru-1942.jpg'),
    caption: 'Discussing the Quit India movement with Nehru, 1942',
    credit: 'Public domain · Wikimedia Commons',
  },
  spinning: {
    src: assetUrl('assets/images/gandhi-spinning-1942.jpg'),
    caption: 'Gandhi spinning at Birla House, Bombay, August 1942',
    credit: 'Photo Kanu Gandhi · Public domain',
  },
  smiling: {
    src: assetUrl('assets/images/gandhi-smiling-1942.jpg'),
    caption: 'Gandhi, August 1942',
    credit: 'Photo Kanu Gandhi · Public domain',
  },
  aruna: {
    src: assetUrl('assets/images/aruna-asaf-ali-1940s.jpg'),
    caption: 'Aruna Asaf Ali in the 1940s',
    credit: 'Public domain · Wikimedia Commons',
  },
  midnight: {
    src: assetUrl('assets/images/nehru-midnight-session-1947.jpg'),
    caption:
      'Nehru during the midnight session of the Constituent Assembly, 14–15 August 1947',
    credit: 'Public domain · Wikimedia Commons',
  },
  sworn: {
    src: assetUrl('assets/images/mountbatten-swears-in-nehru-1947.jpg'),
    caption: 'Nehru sworn in as the first Prime Minister of free India, 15 August 1947',
    credit: 'photodivision.gov.in · Public domain',
  },
} satisfies Record<string, Plate>

export type PlateId = keyof typeof PLATES
