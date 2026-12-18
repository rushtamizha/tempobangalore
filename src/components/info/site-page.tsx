import { CtaBand, FaqList } from "@/components/home/simple-sections";
import { faqJsonLd, JsonLd } from "@/modules/cms/seo";
import { fillTokens, tokenValues } from "@/modules/content/page-blocks";
import { getSettings } from "@/modules/content/queries";
import type { SitePageView } from "@/modules/content/site-pages-server";
import type { Faq } from "@/modules/content/types";
import { PageBody } from "./page-body";
import { PAGE_ICON } from "./page-icons";
import { InfoHero, PolicyLinks } from "./parts";

/**
 * About Us, a policy, or a page added in Admin → Content → Company & policy pages: the header with its key facts, the
 * content, the questions, cards to the other policies (pages in the Policies menu) and the closing band.
 */
export async function SitePage({ view }: { view: SitePageView }) {
  const { site } = await getSettings();
  const values = tokenValues(site);
  const fill = (s: string) => fillTokens(s, values, { dead: view.dead });
  const plain = (s: string) => fillTokens(s, values, { links: false });
  const path = `/${view.slug}`;
  const { layout, content } = view;
  const faqs: Faq[] = content.faqs.map((f, i) => ({ id: `q${i + 1}`, question: plain(f.question), answer: plain(f.answer) }));

  return (
    <>
      <InfoHero
        path={path} name={view.text.name} eyebrow={view.eyebrow} title={plain(view.text.heading)} lead={plain(view.text.summary)}
        facts={content.facts.map((f) => ({ icon: PAGE_ICON[f.icon], value: plain(f.value), label: plain(f.label) }))}
      />
      <PageBody blocks={content.blocks} numbered={layout.numbered} fill={fill} plain={plain} />
      <FaqList faqs={faqs} heading={layout.faqHeading || null} />
      {layout.menu === "policies" && <PolicyLinks current={path} />}
      {layout.band && (
        <CtaBand heading={plain(layout.band.heading)} text={plain(layout.band.text) || null} label={layout.band.label} href={layout.band.href} site={site} />
      )}
      {faqs.length > 0 && <JsonLd data={faqJsonLd(faqs)} />}
    </>
  );
}
