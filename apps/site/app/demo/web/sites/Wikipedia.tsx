import { Languages, Menu, Search, Star, UserRound } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SiteProps } from '../types';
import './Wikipedia.css';

const ARTICLE_URLS: Record<string, string> = {
  'Game-based_learning': 'https://en.wikipedia.org/wiki/Game-based_learning',
  'Learning_through_play': 'https://en.wikipedia.org/wiki/Learning_through_play',
  'Number_sense': 'https://en.wikipedia.org/wiki/Number_sense',
};

const LEARNING = {
  bitesize: 'https://www.bbc.co.uk/bitesize/subjects/z826n39',
  khan: 'https://www.khanacademy.org/math/arithmetic/fraction-arithmetic',
  mathsIsFun: 'https://www.mathsisfun.com/fractions.html',
  nrich: 'https://nrich.maths.org/primary',
  youcubed: 'https://www.youcubed.org/week-inspirational-math/',
};

interface Section {
  id: string;
  title: string;
  body: ReactNode;
  subsections?: { id: string; title: string; body: ReactNode }[];
}

interface Article {
  title: string;
  languages: number;
  lead: ReactNode;
  sections: Section[];
  references: string[];
}

/** A numbered citation marker that jumps to its entry in the References list. */
const Cite = ({ n }: { n: number }) => <sup className="site-wiki-cite"><a href={`#cite-note-${n}`}>[{n}]</a></sup>;

/** The link to another article the demo draws, by its path name. */
const WikiLink = ({ to, children }: { to: keyof typeof ARTICLE_URLS; children: ReactNode }) => <a href={ARTICLE_URLS[to]}>{children}</a>;

const ARTICLES: Record<string, Article> = {
  Number_sense: {
    title: 'Number sense',
    languages: 14,
    lead: (
      <>
        <p>
          <b>Number sense</b> is a person&apos;s intuitive understanding of numbers, their sizes and the relationships between them.
          It includes the ability to compare quantities, to estimate, to decompose and recombine numbers flexibly, and to judge whether the result of a calculation is reasonable.<Cite n={1} />
        </p>
        <p>
          The term is used both in cognitive science, where it describes an ability to perceive approximate quantity that appears early in life, and in education, where it names a broader set of skills that teachers aim to develop through practice, discussion and <WikiLink to="Game-based_learning">play</WikiLink>.<Cite n={2} />
        </p>
      </>
    ),
    sections: [
      {
        id: 'Components',
        title: 'Components',
        body: <p>Researchers usually describe number sense as a cluster of related abilities rather than a single skill.<Cite n={3} /></p>,
        subsections: [
          {
            id: 'Subitising',
            title: 'Subitising',
            body: <p>Subitising is the rapid, accurate recognition of small quantities without counting, typically up to four or five objects. Dot patterns on dice and dominoes draw on this ability.</p>,
          },
          {
            id: 'Magnitude_comparison',
            title: 'Magnitude comparison',
            body: <p>Magnitude comparison is the ability to tell which of two quantities is larger. Accuracy depends on the ratio between the quantities, so 8 and 16 are easier to tell apart than 14 and 16.<Cite n={4} /></p>,
          },
          {
            id: 'Flexible_decomposition',
            title: 'Flexible decomposition',
            body: <p>Pupils with strong number sense see 47 + 38 as 50 + 35, or a fraction such as 3/4 as 1/2 + 1/4. Such part-whole reasoning supports mental calculation.</p>,
          },
        ],
      },
      {
        id: 'Development',
        title: 'Development',
        body: (
          <>
            <p>
              Infants show sensitivity to changes in small quantities within their first year, and children refine their sense of magnitude throughout early schooling.
              A common way to study this is the number line task, in which children mark where a number belongs on a line between two endpoints; younger children tend to space small numbers too widely, a pattern that fades with experience.<Cite n={5} />
            </p>
            <p>Informal experiences such as board games with numbered tracks, cooking and shopping have been associated with gains in number line estimation.</p>
          </>
        ),
      },
      {
        id: 'In_education',
        title: 'In education',
        body: (
          <>
            <p>
              Many curricula name number sense as a goal for primary mathematics.
              Approaches include number talks, in which a class shares different strategies for one calculation, visual models such as ten frames and fraction circles, and open-ended problems with several routes to a solution.<Cite n={6} />
            </p>
            <p>
              Free resources such as <a href={LEARNING.youcubed}>youcubed</a> and <a href={LEARNING.nrich}>NRICH</a> publish activities designed around these ideas, and short games are often used for practice.
            </p>
          </>
        ),
      },
      {
        id: 'Criticism',
        title: 'Criticism',
        body: <p>Some educators argue that the term is used so broadly that it is hard to measure, and that assessments of number sense differ enough between studies to make comparisons difficult.<Cite n={7} /></p>,
      },
    ],
    references: [
      'Hollis, M. (2011). Thinking with Numbers: An Introduction. Riverside Academic Press. pp. 3-9.',
      'Okafor, D.; Lindqvist, S. (2016). "Two meanings of number sense". Journal of Primary Mathematics. 12 (2): 41-58.',
      'Brennan, A. (2014). "A framework for early number". Educational Review Quarterly. 30 (1): 77-95.',
      'Ferreira, L.; Nakamura, K. (2009). "Ratio effects in children\'s comparisons". Developmental Studies. 18 (4): 210-224.',
      'Walsh, P. (2018). The Mental Number Line. Northfield University Press. ISBN 978-0-00-000000-0.',
      'Adeyemi, R. (2020). "Number talks in the primary classroom". Teaching Mathematics Today. 7 (3): 15-22.',
      'Kowalski, J. (2017). "Measuring a moving target". Assessment in Education. 24 (1): 1-12.',
    ],
  },
  'Game-based_learning': {
    title: 'Game-based learning',
    languages: 21,
    lead: (
      <>
        <p>
          <b>Game-based learning</b> (GBL) is an approach to teaching in which games, digital or physical, are used to meet defined learning outcomes.
          It differs from gamification, which adds game elements such as points and badges to activities that are not themselves games.<Cite n={1} />
        </p>
        <p>
          Proponents argue that well-designed games give immediate feedback, let learners fail safely, and sustain practice through challenge that rises with skill.<Cite n={2} />
        </p>
      </>
    ),
    sections: [
      {
        id: 'History',
        title: 'History',
        body: (
          <p>
            Games have long been used for instruction, from strategy games used to teach planning to card and dice games used for arithmetic.
            Educational software became common in schools as personal computers spread, and browser and tablet games later made short practice games widely available.<Cite n={3} />
          </p>
        ),
      },
      {
        id: 'Design_principles',
        title: 'Design principles',
        body: <p>Designers of learning games commonly emphasise a small number of principles.<Cite n={4} /></p>,
        subsections: [
          {
            id: 'Alignment',
            title: 'Alignment',
            body: <p>The core action of the game should be the skill being learned. A fractions game in which players cut a pizza into equal slices aligns the mechanic with the concept; one that rewards correct answers with unrelated mini-games does not.</p>,
          },
          {
            id: 'Feedback_and_challenge',
            title: 'Feedback and challenge',
            body: <p>Immediate, specific feedback helps players correct misconceptions, and difficulty that adapts to performance keeps the game between boredom and frustration.<Cite n={5} /></p>,
          },
        ],
      },
      {
        id: 'Evidence',
        title: 'Evidence',
        body: (
          <p>
            Reviews of classroom studies report modest positive effects on learning compared with conventional instruction, with larger effects when games are combined with teacher-led discussion.
            Effects vary widely by subject, game quality and how much time is spent playing.<Cite n={6} />
          </p>
        ),
      },
      {
        id: 'In_mathematics',
        title: 'In mathematics',
        body: (
          <p>
            Mathematics is one of the most common subjects for learning games, especially for <WikiLink to="Number_sense">number sense</WikiLink>, times tables and fractions.
            Collections such as <a href={LEARNING.bitesize}>BBC Bitesize</a> and <a href={LEARNING.mathsIsFun}>Maths is Fun</a> host free games aimed at primary pupils.
          </p>
        ),
      },
    ],
    references: [
      'Marsh, T. (2015). Playing to Learn. Harbour Books. pp. 12-30.',
      'Delgado, C.; Price, H. (2012). "Why games teach". Learning Sciences Review. 9 (2): 101-119.',
      'Ibrahim, N. (2019). A Short History of Educational Games. Westfield Press.',
      'Sorensen, E. (2017). "Aligning mechanics and outcomes". Game Design for Learning. 4 (1): 5-21.',
      'Chen, Y.; Murphy, O. (2014). "Adaptive difficulty in learning games". Computers in the Classroom. 22 (3): 66-80.',
      'Novak, B. (2021). "Games and achievement: a review". Educational Evidence. 15 (4): 300-327.',
    ],
  },
  Learning_through_play: {
    title: 'Learning through play',
    languages: 17,
    lead: (
      <>
        <p>
          <b>Learning through play</b> is a term used in education and psychology to describe how children make sense of the world through play.
          Through play, children develop social, cognitive, physical and emotional skills, and build early understanding of concepts such as quantity, shape and cause and effect.<Cite n={1} />
        </p>
      </>
    ),
    sections: [
      {
        id: 'Types_of_play',
        title: 'Types of play',
        body: <p>Classifications of play vary, but most distinguish the following broad types.<Cite n={2} /></p>,
        subsections: [
          {
            id: 'Free_play',
            title: 'Free play',
            body: <p>Free play is chosen and directed by the child. Adults provide time, space and materials but do not set goals.</p>,
          },
          {
            id: 'Guided_play',
            title: 'Guided play',
            body: <p>In guided play an adult sets up an environment or a light goal, for example a shop with price labels, and joins in with prompts and questions while the child keeps control of the activity.<Cite n={3} /></p>,
          },
          {
            id: 'Games_with_rules',
            title: 'Games with rules',
            body: <p>Board games, card games and playground games introduce turn-taking, rules and, often, counting. These overlap with <WikiLink to="Game-based_learning">game-based learning</WikiLink>.</p>,
          },
        ],
      },
      {
        id: 'Benefits',
        title: 'Benefits',
        body: (
          <p>
            Studies associate play with gains in language, self-regulation and early mathematics.
            Block play has been linked to spatial reasoning, and games with numbered tracks to <WikiLink to="Number_sense">number sense</WikiLink>.<Cite n={4} />
          </p>
        ),
      },
      {
        id: 'At_home',
        title: 'At home',
        body: (
          <p>
            Everyday activities such as cooking, sorting laundry and planning a trip offer chances for playful learning.
            Sharing a pizza, for instance, is a common first introduction to fractions, an idea also explored in online resources such as <a href={LEARNING.khan}>Khan Academy</a>.<Cite n={5} />
          </p>
        ),
      },
    ],
    references: [
      'Whitfield, R. (2013). Play and the Growing Mind. Elmstead Publishing. pp. 1-24.',
      'Mensah, A.; Thornton, G. (2010). "Classifying play". Early Childhood Journal. 6 (1): 33-47.',
      'Ruiz, M. (2018). "Guided play in the early years". Child Development Perspectives. 11 (2): 90-104.',
      'Park, J. (2016). "Play and early mathematics". Journal of Early Learning. 8 (3): 120-138.',
      'Doherty, S. (2022). Learning at Home. Brookline Press.',
    ],
  },
};

const SEE_ALSO = Object.keys(ARTICLE_URLS);

/** A stub for an article the demo does not write, titled from the address. */
function stubFor(name: string): Article {
  const title = decodeURIComponent(name).replace(/_/g, ' ') || 'Main Page';
  return {
    title,
    languages: 3,
    lead: (
      <p>
        <b>{title}</b> is a topic in the encyclopedia.
        This article is a <i>stub</i>. You can help by expanding it.
      </p>
    ),
    sections: [
      {
        id: 'Overview',
        title: 'Overview',
        body: <p>This section is empty. Related topics include <WikiLink to="Number_sense">number sense</WikiLink> and <WikiLink to="Learning_through_play">learning through play</WikiLink>.</p>,
      },
    ],
    references: [],
  };
}

/** A Wikipedia article in the Vector 2022 skin: header, contents sidebar, title bar, sections, See also and References. */
export default function Wikipedia({ page }: SiteProps) {
  const name = page.url.pathname.replace(/^\/wiki\//, '').replace(/\/$/, '');
  const article = ARTICLES[name] ?? stubFor(name);
  const seeAlso = SEE_ALSO.filter((other) => other !== name);
  const contents = [
    ...article.sections,
    { id: 'See_also', title: 'See also' },
    ...(article.references.length ? [{ id: 'References', title: 'References' }] : []),
  ];
  return (
    <div className="site-wiki">
      <header className="site-wiki-header">
        <span className="site-wiki-icon-button" aria-hidden="true"><Menu size={20} /></span>
        <a className="site-wiki-wordmark" href={ARTICLE_URLS.Number_sense}>
          <strong>Wikipedia</strong>
          <small>The Free Encyclopedia</small>
        </a>
        <div className="site-wiki-search" role="search">
          <Search size={16} />
          <input aria-label="Search Wikipedia" placeholder="Search Wikipedia" />
          <button type="button">Search</button>
        </div>
        <nav className="site-wiki-user" aria-label="Personal tools">
          <span>Donate</span>
          <span>Create account</span>
          <span>Log in</span>
          <UserRound size={18} />
        </nav>
      </header>
      <div className="site-wiki-page">
        <nav className="site-wiki-toc" aria-label="Contents">
          <div className="site-wiki-toc-head">
            <strong>Contents</strong>
            <span>hide</span>
          </div>
          <ul>
            <li><a href="#top">(Top)</a></li>
            {contents.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>{section.title}</a>
                {'subsections' in section && section.subsections && (
                  <ul>
                    {section.subsections.map((sub) => <li key={sub.id}><a href={`#${sub.id}`}>{sub.title}</a></li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <main className="site-wiki-main">
          <div className="site-wiki-titlebar">
            <h1 id="top">{article.title}</h1>
            <span className="site-wiki-languages"><Languages size={16} />{article.languages} languages</span>
          </div>
          <div className="site-wiki-tabs">
            <div>
              <span className="is-selected">Article</span>
              <span>Talk</span>
            </div>
            <div>
              <span className="is-selected">Read</span>
              <span>Edit</span>
              <span>View history</span>
              <span>Tools</span>
              <Star size={16} />
            </div>
          </div>
          <div className="site-wiki-body">
            <p className="site-wiki-from">From Wikipedia, the free encyclopedia</p>
            {article.lead}
            {article.sections.map((section) => (
              <section key={section.id}>
                <h2 id={section.id}>{section.title}</h2>
                {section.body}
                {section.subsections?.map((sub) => (
                  <section key={sub.id}>
                    <h3 id={sub.id}>{sub.title}</h3>
                    {sub.body}
                  </section>
                ))}
              </section>
            ))}
            <h2 id="See_also">See also</h2>
            <ul>
              {seeAlso.map((other) => <li key={other}><a href={ARTICLE_URLS[other]}>{other.replace(/_/g, ' ')}</a></li>)}
              <li><a href={LEARNING.nrich}>NRICH</a> - problems for primary mathematics</li>
            </ul>
            {article.references.length > 0 && (
              <>
                <h2 id="References">References</h2>
                <ol className="site-wiki-refs">
                  {article.references.map((reference, index) => (
                    <li key={reference} id={`cite-note-${index + 1}`}>
                      <a href={`#top`} className="site-wiki-caret" aria-label="Back to top">^</a> {reference}
                    </li>
                  ))}
                </ol>
              </>
            )}
            <div className="site-wiki-categories">
              <span>Categories:</span>
              <span>Education</span>
              <span>Mathematics education</span>
              <span>Learning methods</span>
            </div>
          </div>
          <footer className="site-wiki-footer">
            This page was last edited on 3 November 2026, at 14:22 (UTC).
            Text is available under a Creative Commons licence; additional terms may apply.
          </footer>
        </main>
      </div>
    </div>
  );
}
