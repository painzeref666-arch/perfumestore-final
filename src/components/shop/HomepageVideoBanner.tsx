
'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type HomepageMedia = {
  id: string;
  title: string;
  media_type: 'image' | 'video';
  file_url: string;
};

export default function HomepageVideoBanner() {
  const [media, setMedia] = useState<HomepageMedia | null>(null);

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    supabase
      .from('homepage_media')
      .select('id,title,media_type,file_url')
      .eq('is_active', true)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active && !error && data) setMedia(data as HomepageMedia);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="lifestyle-banner relative isolate overflow-hidden rounded-[2rem] border border-[#C5A46D]/65 bg-[#EFE7DC] px-5 py-6 text-[#271719] shadow-xl shadow-[#3A1715]/10 dark:bg-[#2B1118] dark:text-[#F7F0E8] sm:px-7 sm:py-7 lg:px-10 lg:py-9">

      <div
        aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-[#8A0303]/[0.12] blur-3xl"
      />

      <div
        aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 left-1/4 h-72 w-72 rounded-full bg-[#C5A46D]/[0.16] blur-3xl"
      />

      <div className="relative grid items-center gap-5 lg:grid-cols-[1fr_0.72fr] lg:gap-7">

        <div className="max-w-xl">

          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#8A0303] dark:text-[#E0C27A] sm:text-xs">
            Exousia &amp; Co. Originals
          </p>

          <h2 className="mt-4 font-serif text-3xl font-medium leading-[1.08] tracking-tight text-[#2B191A] dark:text-[#FFF8F0] sm:text-4xl lg:text-5xl">
            More Than a Scent. A Lifestyle.
          </h2>

          <p className="mt-4 max-w-md text-sm leading-6 text-[#65514A] dark:text-[#D8C8BC] sm:text-base sm:leading-7">
            Discover the art of self-expression with Exousia &amp; Co.
            Explore captivating fragrances, beauty essentials, and
            wellness finds thoughtfully selected to elevate your
            everyday moments. From personal indulgence to
            unforgettable celebrations, let us bring beauty,
            confidence, and elegance into every experience.
          </p>

          <p className="mt-4 text-xs font-semibold tracking-[.16em] text-[#8A0303] dark:text-[#E0C27A]">
            YOUR SCENT, YOUR STORY
          </p>

          <Link
            href="/products"
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#8A0303] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-[#700404]/20 transition hover:-translate-y-0.5 hover:bg-[#700404] focus:outline-none focus:ring-2 focus:ring-[#C5A46D] focus:ring-offset-2 focus:ring-offset-[#EFE7DC] dark:focus:ring-offset-[#2B1118]"
          >
            Explore Exousia
            <span aria-hidden="true">→</span>
          </Link>

        </div>

        <div className={`relative mx-auto flex w-full max-w-[420px] items-center justify-center overflow-hidden rounded-[1.4rem] border border-[#C5A46D]/65 bg-[#1E090D] shadow-2xl shadow-[#3A1715]/20 ${media?.media_type === 'image' ? '' : 'min-h-[220px] sm:min-h-[280px] lg:min-h-[350px]'}`}>

          {media ? (
            media.media_type === 'video' ? (
              <video
                key={media.id}
                src={media.file_url}
                muted
                playsInline
                controls
                preload="none"
                className="block max-h-[480px] max-w-full object-contain"
                aria-label={media.title}
              />
            ) : (
              <Image
                src={media.file_url}
                alt={media.title}
                width={1200}
                height={1200}
                unoptimized
                preload="none"
                className="block max-h-[480px] max-w-full object-contain"
              />
            )
          ) : (
            <div className="relative h-[300px] w-full sm:h-[330px] lg:h-[350px]">
              <Image
                src="/assets/images/exousia-signature-collection-banner.png"
                alt="Exousia & Co. Originals signature perfume collection"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 55vw"
                className="object-contain object-center"
              />

              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-black/5"
              />
            </div>
          )}

        </div>

      </div>
    </section>
  );
}
