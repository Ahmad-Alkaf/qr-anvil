import type {Metadata} from 'next';
import {SITE_DESCRIPTION, SITE_NAME, SITE_URL} from '@/lib/constants';
import {HOME_OG_IMAGE, HOME_TWITTER_IMAGE, SITE_TAGLINE} from '@/lib/seo';
import {SITE_METADATA} from '@/lib/site-metadata';

const DEFAULT_TITLE = `Free QR Code Generator | ${SITE_NAME}`;

/** The metadata of the English root layout. */
export const metadata: Metadata = {
	...SITE_METADATA,
	title: {
		default: DEFAULT_TITLE,
		template: `%s | ${SITE_NAME}`
	},
	description: SITE_DESCRIPTION,
	keywords: [
		'QR code generator',
		'free QR code generator',
		'create QR code',
		'custom QR code',
		'QR code maker',
		'tracked QR code',
		'dynamic QR code',
		'QR code with analytics',
		'Wi-Fi QR code',
		'vCard QR code'
	],
	classification: 'QR code generator',
	openGraph: {
		type: 'website',
		locale: 'en_US',
		url: SITE_URL,
		siteName: SITE_NAME,
		title: `Free QR Code Generator — ${SITE_TAGLINE}`,
		description: SITE_DESCRIPTION,
		images: [HOME_OG_IMAGE]
	},
	twitter: {
		card: 'summary_large_image',
		title: `${SITE_NAME} — Free QR Code Generator`,
		description: SITE_DESCRIPTION,
		images: [HOME_TWITTER_IMAGE]
	},
	alternates: {
		canonical: '/'
	}
};
