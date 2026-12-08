import { ImageResponse } from 'next/og';
import { formatPKR } from '@trak/shared';
import { fetchProductDetailServer } from '@/lib/serverApi';

export const runtime = 'nodejs';
export const alt = 'TRAK Footwear Exhibition Silhouette';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function ProductOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const detail = await fetchProductDetailServer(slug);
  const product = detail?.product;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#0E0F12',
          color: '#F7F6F2',
          padding: '64px 72px',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid rgba(255,255,255,0.16)',
            paddingBottom: '24px',
          }}
        >
          <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '0.18em' }}>TRAK</span>
          <span
            style={{
              fontSize: 18,
              color: '#C8F000',
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
            }}
          >
            {product?.story.kicker || 'Editorial Footwear Exhibition'}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', maxWidth: '940px' }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.08, color: '#FFFFFF' }}>
            {product?.title || 'TRAK Footwear Silhouette'}
          </div>
          <div style={{ fontSize: 28, color: 'rgba(247,246,242,0.75)', lineHeight: 1.35 }}>
            {product?.subtitle || 'Architectural footwear engineered for daily urban mileage.'}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            borderTop: '1px solid rgba(255,255,255,0.16)',
            paddingTop: '24px',
          }}
        >
          <span style={{ fontSize: 36, fontWeight: 700, color: '#C8F000' }}>
            {product ? formatPKR(product.pricePaisa) : 'PKR'}
          </span>
          <span style={{ fontSize: 20, color: 'rgba(247,246,242,0.65)' }}>
            Pakistan Courier · Demo Portfolio Showcase
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
