import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { InfoPage } from '../../../components/InfoPage';
import { POLICIES } from '../../../lib/policies';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(POLICIES).map((slug) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const policy = POLICIES[slug];
  if (!policy) return {};
  return {
    title: policy.title,
    description: policy.description,
    alternates: { canonical: `/policies/${slug}` },
  };
}

export default async function PolicyPage({ params }: Props) {
  const policy = POLICIES[(await params).slug];
  if (!policy) notFound();
  return <InfoPage title={policy.title}>{policy.body}</InfoPage>;
}
