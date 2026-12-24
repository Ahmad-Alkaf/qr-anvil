import {Fraunces, Outfit} from 'next/font/google';
import '../globals.css';
import {SiteDocument} from './site-document';

export {metadata} from './layout-metadata';
export {SITE_VIEWPORT as viewport} from '@/lib/site-metadata';

const outfit = Outfit({
	variable: '--font-outfit',
	subsets: ['latin'],
	display: 'swap'
});

const fraunces = Fraunces({
	variable: '--font-fraunces',
	subsets: ['latin'],
	style: ['normal', 'italic'],
	display: 'swap'
});

export default function RootLayout({
	children
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<SiteDocument fontClassName={`${outfit.variable} ${fraunces.variable}`}>
			{children}
		</SiteDocument>
	);
}
