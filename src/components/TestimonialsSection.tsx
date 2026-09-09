import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

interface Testimonial {
  id: string;
  name: string;
  role_or_context: string | null;
  quote: string;
  sport: string | null;
}

export default function TestimonialsSection() {
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function fetchTestimonials() {
      const { data, error } = await supabase
        .from('testimonials')
        .select('id, name, role_or_context, quote, sport')
        .eq('approved', true)
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: false });

      if (mounted) {
        if (!error && data) setTestimonials(data as Testimonial[]);
        setLoading(false);
      }
    }

    fetchTestimonials();
    return () => { mounted = false; };
  }, []);

  if (loading || testimonials.length === 0) return null;

  return (
    <section id="testimonials" className="bg-[#06122F] px-5 py-20 sm:px-10 xl:px-20">
      <div className="mx-auto max-w-[1192px] text-center">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[#70D2AF] px-5 py-1.5 font-['Outfit'] text-[14px] font-medium leading-[1.8] text-[#70D2AF]">
          <span className="text-[14px]">◉</span>Testimonials
        </div>
        <h2 className="mt-5 font-['Outfit'] text-[32px] font-semibold text-[#F4F6FB] sm:text-[40px]">
          What managers are saying
        </h2>
        <div className="mt-[55px] grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {testimonials.map((t) => (
            <article
              key={t.id}
              className="flex min-h-[260px] flex-col justify-between rounded-[16px] border border-[#193066] bg-[linear-gradient(180deg,#0A1A41_0%,#091736_100%)] p-6 text-left shadow-[0_8px_6px_rgba(0,0,0,.12)]"
            >
              <p className="font-['Quicksand'] text-[16px] leading-[1.8] text-[#D6DEF0]">
                “{t.quote}”
              </p>
              <div className="mt-6 flex items-end justify-between gap-4">
                <div>
                  <p className="font-['Outfit'] text-[17px] font-semibold text-[#70D2AF]">{t.name}</p>
                  {t.role_or_context && (
                    <p className="mt-1 font-['Quicksand'] text-[13px] text-[#6B7CA4]">{t.role_or_context}</p>
                  )}
                </div>
                {t.sport && (
                  <span className="shrink-0 rounded-full border border-[#334F90] px-3 py-1 font-['Outfit'] text-[11px] font-semibold uppercase tracking-[.12em] text-[#9DE1C8]">
                    {t.sport}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
