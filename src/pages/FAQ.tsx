import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LifeBuoy, Sparkles, Rocket, PlayCircle } from 'lucide-react';
import { Accordion } from '@/components/ui/accordion';
import { FAQSearch } from '@/components/faq/FAQSearch';
import { FAQCategoryCard } from '@/components/faq/FAQCategoryCard';
import { FAQAccordionItem } from '@/components/faq/FAQAccordionItem';
import { faqItems, type FaqCategory } from '@/data/faqContent';

/**
 * FAQ / Help Center page.
 * Covers tasks #FAQ01 to #FAQ12: search, category cards, two-column accordion.
 */
export default function FAQ() {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<FaqCategory | null>(null);
  const questionsRef = useRef<HTMLDivElement | null>(null);

  // FAQ02 — combined filter (text + category). Empty query => full list.
  const filteredItems = useMemo(() => {
    const q = submittedQuery.trim().toLowerCase();
    return faqItems.filter((item) => {
      const matchesCategory = activeCategory ? item.category === activeCategory : true;
      const matchesQuery = q
        ? item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q)
        : true;
      return matchesCategory && matchesQuery;
    });
  }, [submittedQuery, activeCategory]);

  const handleSearchSubmit = () => {
    setSubmittedQuery(query);
  };

  const handleCategoryClick = (category: FaqCategory) => {
    if (category === 'support') {
      // FAQ03 — Support card placeholder action.
      toast.info('Support channel coming soon', {
        description: 'For now, please reach out to your project manager.',
      });
      return;
    }
    setActiveCategory((prev) => (prev === category ? null : category));
    // Scroll to questions section
    requestAnimationFrame(() => {
      questionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <main className="container mx-auto px-4 py-12 md:py-16 max-w-7xl">
      {/* Hero + Search (FAQ01, FAQ02) */}
      <section className="text-center space-y-5 mb-12">
        <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-foreground">
          Frequently Asked Questions
        </h1>
        <p className="text-muted-foreground text-base md:text-lg max-w-2xl mx-auto">
          Practical guidelines for using BRAIN safely and independently.
        </p>
        <div className="pt-6 max-w-5xl mx-auto">
          <FAQSearch value={query} onChange={setQuery} onSubmit={handleSearchSubmit} />
        </div>
      </section>

      {/* Category Cards (FAQ03–FAQ06) */}
      <section
        aria-label="FAQ categories"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-12"
      >
        <FAQCategoryCard
          icon={LifeBuoy}
          tone="danger"
          title="Support"
          description="Do you still have any questions? Please contact us through support."
          active={false}
          onClick={() => handleCategoryClick('support')}
        />
        <FAQCategoryCard
          icon={Sparkles}
          title="Get to know the BRAIN Platform"
          description="Get an overview of the platform and its features."
          active={activeCategory === 'platform'}
          onClick={() => handleCategoryClick('platform')}
        />
        <FAQCategoryCard
          icon={Rocket}
          title="How to create a project"
          description="Learn how to register a new project within BRAIN."
          active={activeCategory === 'creation'}
          onClick={() => handleCategoryClick('creation')}
        />
        <FAQCategoryCard
          icon={PlayCircle}
          title="Run your project"
          description="How to run agents within your project."
          active={activeCategory === 'execution'}
          onClick={() => handleCategoryClick('execution')}
        />
      </section>

      {/* Divider before questions block */}
      <div className="border-t border-border mb-10" />

      {/* General Questions (FAQ07–FAQ12) */}
      <section ref={questionsRef} aria-labelledby="general-questions-title">
        <div className="flex items-center justify-between mb-8">
          <h2
            id="general-questions-title"
            className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground"
          >
            General Questions
          </h2>
          {activeCategory && (
            <button
              type="button"
              onClick={() => setActiveCategory(null)}
              className="text-sm text-primary hover:underline"
            >
              Clear filter
            </button>
          )}
        </div>

        {filteredItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-10 text-center">
            <p className="text-muted-foreground">
              No questions match your search. Try a different keyword.
            </p>
          </div>
        ) : (
          <Accordion
            type="multiple"
            className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4"
          >
            {filteredItems.map((item) => (
              <FAQAccordionItem
                key={item.id}
                value={item.id}
                question={item.question}
                answer={item.answer}
              />
            ))}
          </Accordion>
        )}
      </section>
    </main>
  );
}
