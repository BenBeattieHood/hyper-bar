import { useState } from 'react';
import { Bookmark, ChefHat, ChevronRight, Clock, Heart, Play, Printer, Search, Star, UserRound, Users } from 'lucide-react';
import { Art } from '../shared';
import type { SiteProps } from '../types';
import './Recipe.css';

type Ingredient = string | { heading: string };

interface RecipeData {
  slug: string;
  title: string;
  rating: number;
  ratings: number;
  prep: string;
  cook: string;
  difficulty: string;
  serves: string;
  description: string;
  ingredients: Ingredient[];
  method: string[];
  nutritionBasis: string;
  nutrition: [label: string, value: string][];
  tags: string[];
  /** Minutes, for cards. */
  minutes: number;
}

/** A recipe card in a collection; only the recipes the demo draws are links. */
interface CardData {
  title: string;
  rating: number;
  ratings: number;
  minutes: number;
  slug?: string;
}

const SITE = 'https://www.bbcgoodfood.com';
const COLLECTION_URL = `${SITE}/recipes/collection/kids-recipes`;

const RECIPES: RecipeData[] = [
  {
    slug: 'mini-pizzas',
    title: 'Mini pizzas',
    rating: 4.7,
    ratings: 214,
    prep: '20 mins',
    cook: '12 mins',
    difficulty: 'Easy',
    serves: 'Makes 8',
    minutes: 32,
    description: 'Let the kids loose on these speedy mini pizzas made with a no-yeast yoghurt dough. Set out bowls of toppings so everyone can build their own - perfect for a Friday night in or a birthday party.',
    ingredients: [
      { heading: 'For the dough' },
      '250g self-raising flour, plus extra for dusting',
      '250g natural yoghurt',
      'pinch of salt',
      '1 tsp olive oil',
      { heading: 'For the topping' },
      '4 tbsp passata',
      '1 tsp dried oregano',
      '125g ball mozzarella, torn into pieces',
      'handful of cherry tomatoes, halved',
      '½ yellow pepper, finely chopped',
      '4 slices ham, torn (optional)',
      'a few basil leaves, to serve',
    ],
    method: [
      'Heat the oven to 220C/200C fan/gas 7 and line two baking trays with baking parchment.',
      'Tip the flour and salt into a large bowl, add the yoghurt and stir with a cutlery knife until it starts to clump together. Use floured hands to bring it into a soft dough.',
      'Divide the dough into 8 balls. Let the kids flatten each one with their palms into a rough 10cm circle, then place on the trays.',
      'Mix the passata with the oregano and spread a spoonful over each base, leaving a small border around the edge.',
      'Scatter over the mozzarella and let everyone add their favourite toppings. Brush the edges with a little oil.',
      'Bake for 10-12 mins until the bases are golden and the cheese is bubbling. Leave to cool for a few minutes, then scatter with basil and serve.',
    ],
    nutritionBasis: 'per pizza',
    tags: ['Kid friendly', 'Easy', 'Freezable'],
    nutrition: [['kcal', '198'], ['fat', '5g'], ['saturates', '3g'], ['carbs', '27g'], ['sugars', '3g'], ['fibre', '1g'], ['protein', '10g'], ['salt', '0.8g']],
  },
  {
    slug: 'banana-pancakes',
    title: 'Banana pancakes',
    rating: 4.6,
    ratings: 389,
    prep: '5 mins',
    cook: '15 mins',
    difficulty: 'Easy',
    serves: 'Serves 4',
    minutes: 20,
    description: 'Fluffy little pancakes sweetened with ripe banana, so they need no added sugar. Children can mash, mix and even help with the flipping while a grown-up keeps an eye on the pan.',
    ingredients: [
      '2 ripe bananas',
      '2 large eggs',
      '150ml milk',
      '1 tsp vanilla extract (optional)',
      '150g self-raising flour',
      '1 tsp baking powder',
      'small knob of butter or a little oil, for frying',
      { heading: 'To serve' },
      'blueberries',
      'natural yoghurt',
      'drizzle of maple syrup',
    ],
    method: [
      'Mash the bananas in a large bowl with a fork until mostly smooth.',
      'Whisk in the eggs, milk and vanilla, if using.',
      'Add the flour and baking powder and stir until just combined - a few lumps are fine.',
      'Heat a large non-stick frying pan over a medium heat and add a little butter. Drop in tablespoons of batter, leaving space between each one.',
      'Cook for 1-2 mins until bubbles appear on the surface and the undersides are golden, then flip and cook for 1 min more. Keep warm while you cook the rest.',
      'Serve in stacks with blueberries, a spoonful of yoghurt and a little maple syrup.',
    ],
    nutritionBasis: 'per serving',
    tags: ['Vegetarian', 'Kid friendly', 'Breakfast'],
    nutrition: [['kcal', '236'], ['fat', '6g'], ['saturates', '2g'], ['carbs', '37g'], ['sugars', '10g'], ['fibre', '2g'], ['protein', '9g'], ['salt', '0.6g']],
  },
  {
    slug: 'rainbow-fruit-skewers',
    title: 'Rainbow fruit skewers',
    rating: 4.8,
    ratings: 156,
    prep: '15 mins',
    cook: 'No cook',
    difficulty: 'Easy',
    serves: 'Makes 8',
    minutes: 15,
    description: 'A bright, no-cook snack that kids can make all by themselves. Thread the fruit in rainbow order and serve with a honey yoghurt dip for parties, picnics or after school.',
    ingredients: [
      '8 strawberries, hulled and halved',
      '1 small orange, peeled and segmented',
      '1 small mango, cut into chunks',
      '2 kiwis, peeled and cut into chunks',
      '80g green grapes',
      '80g blueberries',
      '80g red grapes',
      { heading: 'For the dip' },
      '150g Greek yoghurt',
      '1 tsp runny honey',
      'a few drops of vanilla extract',
      { heading: 'You will need' },
      '8 wooden skewers',
    ],
    method: [
      'Wash all the fruit and pat dry. A grown-up can cut the mango; older children can use a table knife to chop the kiwi and strawberries.',
      'Set the fruit out in bowls in rainbow order: red, orange, yellow, green, blue and purple.',
      'Thread one piece of each fruit onto each skewer, starting with a strawberry and finishing with a red grape. For little ones, snip off the sharp tips first.',
      'Stir the yoghurt, honey and vanilla together in a small bowl to make the dip.',
      'Serve straight away, or cover and chill for up to 2 hrs.',
    ],
    nutritionBasis: 'per skewer with dip',
    tags: ['Vegetarian', 'Gluten-free', 'No cook'],
    nutrition: [['kcal', '74'], ['fat', '1g'], ['saturates', '1g'], ['carbs', '13g'], ['sugars', '12g'], ['fibre', '2g'], ['protein', '3g'], ['salt', '0.03g']],
  },
];

const EXTRA_CARDS: CardData[] = [
  { title: 'Cheesy veggie muffins', rating: 4.5, ratings: 97, minutes: 35 },
  { title: 'Frozen yoghurt bark', rating: 4.4, ratings: 61, minutes: 10 },
  { title: 'Sweetcorn fritters', rating: 4.6, ratings: 248, minutes: 25 },
  { title: 'Chicken pitta pockets', rating: 4.3, ratings: 73, minutes: 20 },
  { title: 'Mini fruit crumbles', rating: 4.7, ratings: 132, minutes: 40 },
  { title: 'Rainbow veggie wraps', rating: 4.2, ratings: 45, minutes: 15 },
  { title: 'Oaty banana cookies', rating: 4.5, ratings: 186, minutes: 25 },
  { title: 'Pea & mint dip', rating: 4.1, ratings: 38, minutes: 10 },
  { title: 'Hidden veg pasta sauce', rating: 4.6, ratings: 311, minutes: 35 },
];

const VIDEOS = [
  { url: 'https://www.youtube.com/watch?v=pizzaKids01', title: 'Easy homemade pizza with kids', length: '8:42' },
  { url: 'https://www.youtube.com/watch?v=rainbowPan7', title: 'Rainbow pancakes kids will love', length: '9:15' },
  { url: 'https://www.youtube.com/watch?v=kidsLunch05', title: '5 lunches kids can make themselves', length: '12:03' },
  { url: 'https://www.youtube.com/watch?v=snackKids07', title: 'Healthy snacks kids can make', length: '7:28' },
];

const NAV = ['Recipes', 'Collections', 'Health', 'Inspiration', 'Reviews', 'Subscribe'];

const ALL_CARDS: CardData[] = [
  ...RECIPES.map(({ title, rating, ratings, minutes, slug }) => ({ title, rating, ratings, minutes, slug })),
  ...EXTRA_CARDS,
];

/** The first letter in capitals, as page headings read. */
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Five stars, filled up to the rating rounded to the nearest whole star. */
function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  return (
    <span className="site-gf-stars" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star key={star} size={size} strokeWidth={1.5} className={star <= Math.round(rating) ? 'is-filled' : undefined} fill="currentColor" />
      ))}
    </span>
  );
}

/** A recipe card with its picture, title, rating and time, linked when the demo draws that recipe. */
function RecipeCard({ card }: { card: CardData }) {
  const body = (
    <>
      <Art className="site-gf-card-art" seed={`gf-${card.title}`}>
        <span className="site-gf-card-save" aria-hidden="true"><Heart size={18} strokeWidth={2} /></span>
      </Art>
      <span className="site-gf-card-body">
        <span className="site-gf-card-label">Recipe</span>
        <strong>{card.title}</strong>
        <span className="site-gf-card-rating"><Stars rating={card.rating} size={14} /> {card.ratings} ratings</span>
        <span className="site-gf-card-meta">
          <span><Clock size={14} strokeWidth={2} /> {card.minutes} mins</span>
          <span><ChefHat size={14} strokeWidth={2} /> Easy</span>
        </span>
      </span>
    </>
  );
  return card.slug
    ? <a className="site-gf-card" href={`${SITE}/recipes/${card.slug}`}>{body}</a>
    : <div className="site-gf-card">{body}</div>;
}

/** The site header: wordmark, section nav, search and sign-in. */
function Header({ query }: { query: string }) {
  return (
    <header className="site-gf-header">
      <div className="site-gf-masthead">
        <a className="site-gf-wordmark" href={COLLECTION_URL}>Good Food</a>
        <nav className="site-gf-nav" aria-label="Sections">
          {NAV.map((item) => <span key={item}>{item}</span>)}
        </nav>
        <form className="site-gf-search" action={`${SITE}/search`} role="search">
          <input name="q" defaultValue={query} placeholder="Search recipes" aria-label="Search recipes" autoComplete="off" />
          <button type="submit" aria-label="Search"><Search size={18} strokeWidth={2.25} /></button>
        </form>
        <span className="site-gf-signin"><UserRound size={20} strokeWidth={1.75} />Sign in</span>
      </div>
    </header>
  );
}

/** The trail above a recipe's title: Home, Recipes, the kids' collection and the recipe. */
function Breadcrumbs({ current }: { current: string }) {
  return (
    <nav className="site-gf-crumbs" aria-label="Breadcrumb">
      <span>Home</span>
      <ChevronRight size={14} aria-hidden="true" />
      <span>Recipes</span>
      <ChevronRight size={14} aria-hidden="true" />
      <a href={COLLECTION_URL}>Kids recipes</a>
      <ChevronRight size={14} aria-hidden="true" />
      <span>{current}</span>
    </nav>
  );
}

/** A recipe page: title, rating and times beside the hero, nutrition, ingredients, method and a rail of kids' ideas. */
function RecipePage({ recipe }: { recipe: RecipeData }) {
  const [done, setDone] = useState<number[]>([]);
  const others = RECIPES.filter((other) => other.slug !== recipe.slug);
  return (
    <main className="site-gf-main">
      <Breadcrumbs current={recipe.title} />
      <section className="site-gf-hero">
        <div className="site-gf-intro">
          <h1>{recipe.title}</h1>
          <p className="site-gf-rating">
            <Stars rating={recipe.rating} size={18} />
            <span>{recipe.rating.toFixed(1)} ({recipe.ratings} ratings)</span>
          </p>
          <p className="site-gf-byline">By <strong>Good Food team</strong></p>
          <ul className="site-gf-facts">
            <li><Clock size={18} strokeWidth={1.75} /><span><strong>Prep:</strong> {recipe.prep}</span></li>
            <li><Clock size={18} strokeWidth={1.75} /><span><strong>Cook:</strong> {recipe.cook}</span></li>
            <li><ChefHat size={18} strokeWidth={1.75} /><span>{recipe.difficulty}</span></li>
            <li><Users size={18} strokeWidth={1.75} /><span>{recipe.serves}</span></li>
          </ul>
          <p className="site-gf-description">{recipe.description}</p>
          <p className="site-gf-tags">
            {recipe.tags.map((tag) => <span key={tag}>{tag}</span>)}
          </p>
          <div className="site-gf-buttons">
            <span className="site-gf-button is-primary"><Bookmark size={18} strokeWidth={2} />Save recipe</span>
            <span className="site-gf-button"><Printer size={18} strokeWidth={2} />Print</span>
          </div>
        </div>
        <Art className="site-gf-hero-art" seed={`gf-${recipe.title}`} />
      </section>

      <section className="site-gf-nutrition" aria-label="Nutrition">
        <h2>Nutrition: <span>{recipe.nutritionBasis}</span></h2>
        <dl>
          {recipe.nutrition.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="site-gf-cook">
        <section className="site-gf-ingredients">
          <h2>Ingredients</h2>
          {recipe.ingredients.length ? (
            <ul>
              {recipe.ingredients.map((item) => typeof item === 'string'
                ? <li key={item}>{item}</li>
                : <li key={item.heading} className="site-gf-subheading">{item.heading}</li>)}
            </ul>
          ) : <p className="site-gf-note">The ingredients for this recipe are being checked by our cookery team. Please come back soon.</p>}
        </section>
        <section className="site-gf-method">
          <h2>Method</h2>
          {recipe.method.length ? (
            <ol>
              {recipe.method.map((step, index) => (
                <li key={step} className={done.includes(index) ? 'is-done' : undefined}>
                  <button type="button" onClick={() => setDone(done.includes(index) ? done.filter((item) => item !== index) : [...done, index])}>
                    Step {index + 1}
                  </button>
                  <p>{step}</p>
                </li>
              ))}
            </ol>
          ) : <p className="site-gf-note">The method for this recipe is on its way. In the meantime, try one of the ideas below.</p>}
        </section>
      </div>

      <section className="site-gf-rail">
        <h2>Kids will love these</h2>
        <div className="site-gf-rail-items">
          {others.map((other) => (
            <a key={other.slug} className="site-gf-rail-item" href={`${SITE}/recipes/${other.slug}`}>
              <Art className="site-gf-rail-art" seed={`gf-${other.title}`} />
              <span className="site-gf-card-label">Recipe</span>
              <strong>{other.title}</strong>
              <Stars rating={other.rating} size={13} />
            </a>
          ))}
          {VIDEOS.map((video) => (
            <a key={video.url} className="site-gf-rail-item" href={video.url}>
              <Art className="site-gf-rail-art" seed={`yt-${new URL(video.url).searchParams.get('v')}`}>
                <span className="site-gf-play" aria-hidden="true"><Play size={18} fill="currentColor" strokeWidth={0} /></span>
                <span className="site-gf-length">{video.length}</span>
              </Art>
              <span className="site-gf-card-label">Video</span>
              <strong>{video.title}</strong>
              <span className="site-gf-rail-source">YouTube</span>
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}

/** A collection or search results: heading, intro and a grid of recipe cards. */
function CollectionPage({ heading, intro, cards }: { heading: string; intro: string; cards: CardData[] }) {
  return (
    <main className="site-gf-main">
      <header className="site-gf-collection-head">
        <h1>{heading}</h1>
        <p>{intro}</p>
      </header>
      <p className="site-gf-count">Showing {cards.length} recipes</p>
      <div className="site-gf-grid">
        {cards.map((card) => <RecipeCard key={card.title} card={card} />)}
      </div>
    </main>
  );
}

/** A recipe the demo has no data for, named from the tab's title. */
function unknownRecipe(slug: string, pageTitle: string): RecipeData {
  const title = sentence(pageTitle.replace(/ - [^-]*$/, '').replace(/ recipe$/i, '').trim() || slug.replace(/-/g, ' '));
  return {
    slug,
    title,
    rating: 4.4,
    ratings: 52,
    prep: '15 mins',
    cook: '20 mins',
    difficulty: 'Easy',
    serves: 'Serves 4',
    minutes: 35,
    description: `Our ${title.toLowerCase()} is a family favourite that is simple enough for young cooks to help with, from measuring and mixing to the all-important taste test.`,
    ingredients: [],
    method: [],
    nutritionBasis: 'per serving',
    tags: ['Kid friendly'],
    nutrition: [['kcal', '312'], ['fat', '11g'], ['saturates', '4g'], ['carbs', '41g'], ['sugars', '8g'], ['fibre', '4g'], ['protein', '12g'], ['salt', '0.7g']],
  };
}

/** BBC Good Food: recipe pages, the kids' collection and search results, from the address's path. */
export default function Recipe({ page }: SiteProps) {
  const steps = page.url.pathname.split('/').filter(Boolean);
  const query = page.url.pathname === '/search' ? page.url.searchParams.get('q')?.trim() ?? '' : '';

  let content;
  if (steps[0] === 'recipes' && steps[1] && steps[1] !== 'collection') {
    const recipe = RECIPES.find((candidate) => candidate.slug === steps[1]);
    content = <RecipePage key={steps[1]} recipe={recipe ?? unknownRecipe(steps[1], page.title)} />;
  } else if (page.url.pathname === '/search') {
    const words = query.toLowerCase().split(/\s+/).filter((word) => word.length > 2);
    const matches = ALL_CARDS.filter((card) => words.some((word) => card.title.toLowerCase().includes(word)));
    content = (
      <CollectionPage
        heading={query ? `Results for "${query}"` : 'Search recipes'}
        intro={matches.length ? 'Recipes from our kids collection that match your search.' : 'We could not find an exact match, so here are some family favourites to try instead.'}
        cards={matches.length ? matches : ALL_CARDS}
      />
    );
  } else {
    const slug = steps[0] === 'recipes' && steps[1] === 'collection' ? steps[2] : undefined;
    const kids = !slug || slug === 'kids-recipes';
    content = (
      <CollectionPage
        heading={kids ? 'Kids recipes' : sentence((slug ?? '').replace(/-/g, ' '))}
        intro={kids
          ? 'Get the kids cooking with our easy, fun recipes for little chefs. From build-your-own pizzas to fruity skewers, these ideas are simple enough for small hands and tasty enough for the whole family.'
          : 'A hand-picked collection of easy, crowd-pleasing recipes from the Good Food team.'}
        cards={ALL_CARDS}
      />
    );
  }

  return (
    <div className="site-gf">
      <Header query={query} />
      {content}
      <footer className="site-gf-footer">
        <span className="site-gf-wordmark">Good Food</span>
        <span>About us</span>
        <span>Contact</span>
        <span>Cookie settings</span>
        <span>Privacy policy</span>
      </footer>
    </div>
  );
}
