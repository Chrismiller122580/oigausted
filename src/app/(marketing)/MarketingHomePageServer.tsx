import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getGigCategories } from '@/lib/categories';
import { getCategoryIcon } from '@/lib/icon-registry';
import {
  isMissingDeletedAtColumn,
  publicGigWhere,
  publicGigWhereFallback,
} from '@/lib/public-gigs';
import type { Prisma } from '@prisma/client';
import { countAllCountrySellers } from '@/lib/country-stats';
import { MarketingHomeView } from './MarketingHomeView';
import { compareBuyerListing, isEnglishTitle } from '@/lib/buyer-ranking';

async function resolvePublicGigWhere(): Promise<Prisma.GigWhereInput> {
  const where = publicGigWhere();
  try {
    await prisma.gig.count({ where });
    return where;
  } catch (e) {
    if (isMissingDeletedAtColumn(e)) {
      console.warn('[Homepage] deletedAt filter unavailable, using isActive-only fallback');
      return publicGigWhereFallback();
    }
    throw e;
  }
}

const loadMarketingHomeData = unstable_cache(
  async () => {
  const allCategories = await getGigCategories();
  const topCategoryNames = allCategories.slice(0, 12).map((c) => c.name);

  let publicWhere: Prisma.GigWhereInput = publicGigWhereFallback();
  try {
    publicWhere = await resolvePublicGigWhere();
  } catch (e) {
    console.error('Failed to resolve public gig filters for homepage:', e);
  }

  // Pro counts per category (active gigs only)
  let proCountMap: Record<string, number> = {};
  try {
    const gigCounts = await prisma.gig.groupBy({
      by: ['category'],
      where: { ...publicWhere, category: { in: topCategoryNames } },
      _count: { id: true },
    });
    proCountMap = Object.fromEntries(
      gigCounts
        .filter((g: { category: string | null }) => g.category)
        .map((g: { category: string | null; _count: { id: number } }) => [
          g.category!,
          g._count.id,
        ])
    );
  } catch (e) {
    console.error('Failed to load category pro counts:', e);
  }

  const popularCategories = topCategoryNames
    .map((name) => {
      const cat = allCategories.find((c) => c.name === name);
      return {
        name,
        icon: getCategoryIcon(name),
        description: (cat?.description as string | undefined) || 'Profesionales locales disponibles',
        proCount: proCountMap[name] || 0,
      };
    })
    .filter((cat) => cat.proCount > 0);

  // Live stats (active gigs only)
  let stats = { gigs: 0, reviews: 0, cities: 0, sellers: 0 };
  try {
    const [listedGigs, totalReviews, cityAgg, totalSellers] = await Promise.all([
      prisma.gig.findMany({
        where: publicWhere,
        select: { title: true },
      }),
      prisma.review.count(),
      prisma.gig.findMany({
        where: { ...publicWhere, city: { not: null } },
        select: { city: true },
        distinct: ['city'],
      }),
      prisma.user.count({ where: { role: 'seller', isActive: true } }),
    ]);
    const listedCount = listedGigs.filter((g: { title: string | null }) => (g.title || '').trim().length >= 10).length;
    stats = {
      gigs: listedCount,
      reviews: totalReviews,
      cities: cityAgg.length,
      sellers: totalSellers,
    };
  } catch (e) {
    console.error('Failed to load homepage stats:', e);
  }

  // Popular gigs for horizontal scroll (active, non-deleted only)
  let popularGigs: {
    id: string;
    title: string;
    price: number;
    category: string | null;
    imageUrl: string | null;
    city: string | null;
    isRemote: boolean | null;
    seller: {
      name: string | null;
      businessName: string | null;
      rating: number | null;
      reviewCount: number | null;
      city: string | null;
    } | null;
  }[] = [];

  try {
    popularGigs = await prisma.gig.findMany({
      where: {
        ...publicWhere,
        // Only show gigs with a real cover image in "Populares cerca de ti"
        AND: [{ imageUrl: { not: null } }, { imageUrl: { not: '' } }],
      },
      orderBy: { createdAt: 'desc' },
      take: 80,
      select: {
        id: true,
        title: true,
        price: true,
        category: true,
        imageUrl: true,
        city: true,
        isRemote: true,
        seller: {
          select: {
            name: true,
            businessName: true,
            rating: true,
            reviewCount: true,
            city: true,
          },
        },
      },
    });
    popularGigs = popularGigs
      .filter((g) => (g.title || '').trim().length >= 10)
      .filter((g) => !isEnglishTitle(g.title))
      .sort(compareBuyerListing)
      .slice(0, 12);
  } catch (e) {
    console.error('Failed to load popular gigs:', e);
  }

  // Real recent positive reviews, fallback to curated static
  let testimonials = [
    {
      quote:
        'Encontré una plomera excelente en 20 minutos. El trabajo quedó perfecto y el pago fue seguro con Wompi.',
      name: 'Laura Mendoza',
      role: 'Propietaria',
      city: 'Bucaramanga',
    },
    {
      quote:
        'Contraté un fotógrafo para el evento de mi empresa. Calidad profesional, comunicación directa y precio justo.',
      name: 'Carlos Ramírez',
      role: 'Gerente de Eventos',
      city: 'Bogotá',
    },
    {
      quote:
        'La tutora de inglés que encontré aquí es increíble. Mis hijos avanzaron muchísimo en solo un mes.',
      name: 'Sofía Vargas',
      role: 'Madre de familia',
      city: 'Medellín',
    },
    {
      quote:
        'Publicar mi servicio de catering fue muy fácil. Ya tengo clientes recurrentes gracias a las reseñas reales.',
      name: 'Andrés López',
      role: 'Chef & Catering',
      city: 'Cali',
    },
  ];

  try {
    const recentReviews = await prisma.review.findMany({
      where: {
        rating: { gte: 4 },
        comment: { not: null },
      },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: {
        rating: true,
        comment: true,
        reviewer: {
          select: {
            name: true,
            city: true,
          },
        },
        seller: {
          select: {
            businessName: true,
            name: true,
          },
        },
      },
    });

    type ReviewRow = {
      rating: number;
      comment: string | null;
      reviewer: { name: string | null; city: string | null } | null;
      seller: { businessName: string | null; name: string | null } | null;
    };
    const mapped = (recentReviews as ReviewRow[])
      .filter((r) => r.comment && r.comment.trim().length > 20)
      .slice(0, 4)
      .map((r) => ({
        quote: (r.comment || '').trim(),
        name: r.reviewer?.name || 'Cliente',
        role: r.seller?.businessName || r.seller?.name || 'Profesional',
        city: r.reviewer?.city || 'Colombia',
      }));

    if (mapped.length >= 2) {
      testimonials = mapped;
    }
  } catch (e) {
    console.error('Failed to load real testimonials, using static:', e);
  }

  return {
    categories: popularCategories,
    stats,
    popularGigs,
    testimonials,
  };
  },
  ['marketing-home-data'],
  { revalidate: 60, tags: ['homepage'] }
);

export default async function MarketingHomePageServer() {
  const [data, sellerCounts] = await Promise.all([
    loadMarketingHomeData(),
    countAllCountrySellers(),
  ]);

  return (
    <MarketingHomeView
      categories={data.categories}
      stats={data.stats}
      popularGigs={data.popularGigs}
      testimonials={data.testimonials}
      sellerCounts={sellerCounts}
    />
  );
}