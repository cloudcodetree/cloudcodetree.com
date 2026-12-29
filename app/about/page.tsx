import type { Metadata } from 'next';
import ClientLayout from '../components/ClientLayout';
import HomePage from '../components/HomePage';

export const metadata: Metadata = {
  title: 'About · Chris Harper',
  description: 'Chris Harper builds agentic engineering tooling, AI products and cloud platforms, and publishes hands-on tutorials and daily AI news.',
  alternates: { canonical: 'https://cloudcodetree.com/about/' },
  openGraph: {
    title: 'About · Chris Harper',
    description: 'Agentic engineering, developer tooling and cloud platforms, built for teams that ship. Products, hands-on tutorials and daily AI news.',
    url: 'https://cloudcodetree.com/about/',
    siteName: 'CloudCodeTree',
    type: 'profile',
  },
};

export default function About() {
  return (
    <ClientLayout>
      <HomePage />
    </ClientLayout>
  );
}
