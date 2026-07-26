/**
 * Curated subset of data/example_advertisers.txt for the brief screen's
 * example chips. Chosen to span the range the planner needs to handle: a
 * couple of crisp, detail-rich briefs, a couple of mid-detail ones, and one
 * deliberately vague brief that will fail straight through to the
 * clarification flow.
 */
export type ExampleBrief = {
  id: string;
  label: string;
  text: string;
};

export const EXAMPLE_BRIEFS: ExampleBrief[] = [
  {
    id: "dog-food",
    label: "Premium dog food",
    text: "We sell premium dog food for senior dogs, targeting owners who care about joint health and longevity. Grain-free, vet-formulated, subscription-based.",
  },
  {
    id: "activewear",
    label: "Sustainable activewear",
    text: "A sustainable activewear brand for women. Made from recycled ocean plastic. Price point sits between Lululemon and Girlfriend Collective.",
  },
  {
    id: "vague-feel-better",
    label: "Deliberately vague",
    text: "We help people feel better.",
  },
  {
    id: "backcountry-outerwear",
    label: "Backcountry outerwear",
    text: "Technical outerwear for serious backcountry skiers. Our shells are what patrollers wear. Starts at $650, goes up from there.",
  },
  {
    id: "dental-saas",
    label: "B2B dental SaaS",
    text: "B2B SaaS for dental practices. We automate their patient recall workflow.",
  },
  {
    id: "leather-handbags",
    label: "Luxury leather goods",
    text: "Custom-fit leather handbags, Italian-made, handcrafted in Florence. Minimum order ships in 6 weeks. Average price point $1,200.",
  },
];
