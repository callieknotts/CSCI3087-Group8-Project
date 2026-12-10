import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { getReviewSummary, listCards, listReviewStates, listStarredCardIds } from '../api/decksApi';
import { useLoad } from '../hooks/useLoad';
import { paths } from '../routes';
import { loadDecksWithSubdecks } from '../utils/loadDecks';
import { activityCalendar, historyStats, libraryStats, PROGRESS_STAGES } from '../utils/profileStats';
import './ProfileStats.css';

// Everything the stats need: decks (with subdecks and cards), review states, stars and the
// reviews-per-day summary. Loaded apart from the account details, so if the stats fail the
// rest of the profile still works.
async function loadStats() {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [decks, review, starred, summary] = await Promise.all([
    loadDecksWithSubdecks(),
    listReviewStates(),
    listStarredCardIds(),
    getReviewSummary(timeZone),
  ]);
  const withCards = await Promise.all(decks.map(async (deck) => ({ ...deck, cards: await listCards(deck.id) })));
  const states = new Map(review.states.map((s) => [s.card_id, s]));

  return {
    library: libraryStats(withCards, states, starred),
    history: historyStats(summary),
    calendar: activityCalendar(summary),
  };
}

const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

function Tile({ label, value, sub, icon }) {
  return (
    <div className="pstat-tile">
      {icon && (
        <span className="pstat-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <div>
        <p className="pstat-label">{label}</p>
        <p className="pstat-value">{value}</p>
        {sub && <p className="pstat-sub">{sub}</p>}
      </div>
    </div>
  );
}

function Panel({ title, note, children, className = '' }) {
  return (
    <section className={`pstat-panel ${className}`}>
      <header className="pstat-panel-head">
        <h3>{title}</h3>
        {note && <p>{note}</p>}
      </header>
      {children}
    </section>
  );
}

const DAY_FORMAT = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' };
const dayText = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, DAY_FORMAT);
const monthText = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' });

function ActivityCalendar({ calendar, reviews30 }) {
  const { columns, months } = calendar;
  // on a narrow screen the calendar scrolls sideways: start at the right, on the recent weeks
  const scrollRef = useRef(null);
  useEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollLeft = box.scrollWidth;
  }, []);
  // skip the first month label if the next one is too close to fit beside it
  const showMonth = (w) => months[w] && !(w === 0 && (months[1] || months[2]));

  return (
    <Panel
      title="Activity"
      note={`${plural(reviews30, 'review')} in the last 30 days`}
      className="pstat-panel--wide"
    >
      <div className="pcal-scroll" ref={scrollRef}>
        <div className="pcal" role="img" aria-label={`Reviews per day over the past year. ${plural(reviews30, 'review')} in the last 30 days.`}>
          <div className="pcal-months" aria-hidden="true">
            {columns.map((_, w) => (
              <span key={w}>{showMonth(w) ? monthText(months[w]) : ''}</span>
            ))}
          </div>
          <div className="pcal-days" aria-hidden="true">
            <span />
            <span>Mon</span>
            <span />
            <span>Wed</span>
            <span />
            <span>Fri</span>
            <span />
          </div>
          <div className="pcal-grid">
            {columns.map((column, w) => (
              <div key={w} className="pcal-week">
                {column.map((cell, i) =>
                  cell ? (
                    <span
                      key={i}
                      className={`pcal-cell pcal-cell--${cell.level}`}
                      title={`${cell.reviews ? plural(cell.reviews, 'review') : 'No reviews'} on ${dayText(cell.date)}`}
                    />
                  ) : (
                    <span key={i} className="pcal-cell pcal-cell--empty" />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="pcal-legend" aria-hidden="true">
        <span>Less</span>
        {[0, 1, 2, 3, 4].map((n) => (
          <span key={n} className={`pcal-cell pcal-cell--${n}`} />
        ))}
        <span>More</span>
      </div>
    </Panel>
  );
}

function CardProgress({ progress, total }) {
  return (
    <Panel title="Card progress" note={total ? `${plural(total, 'card')} across all decks` : 'No cards yet'}>
      {total > 0 && (
        <div className="pprog-bar" role="img" aria-label={PROGRESS_STAGES.map((s) => `${s.label} ${progress[s.key]}`).join(', ')}>
          {PROGRESS_STAGES.map((stage) =>
            progress[stage.key] ? (
              <span
                key={stage.key}
                className={`pprog-seg pprog-seg--${stage.key}`}
                style={{ flexGrow: progress[stage.key] }}
                title={`${stage.label}: ${plural(progress[stage.key], 'card')}`}
              />
            ) : null,
          )}
        </div>
      )}
      <ul className="pprog-legend">
        {PROGRESS_STAGES.map((stage) => (
          <li key={stage.key}>
            <span className={`pprog-swatch pprog-seg--${stage.key}`} aria-hidden="true" />
            <span className="pprog-name">
              {stage.label}
              <small>{stage.hint}</small>
            </span>
            <span className="pprog-count">
              {progress[stage.key].toLocaleString()}
              {total > 0 && <small>{Math.round((progress[stage.key] / total) * 100)}%</small>}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function BiggestDecks({ biggest }) {
  const top = biggest[0]?.cards ?? 0;
  return (
    <Panel title="Biggest decks" note={biggest.length ? 'By number of cards' : 'Add cards to a deck to see it here'}>
      <ol className="pbig">
        {biggest.map((deck) => (
          <li key={deck.id}>
            <Link to={paths.deck(deck.id)} className="pbig-name">
              {deck.name}
            </Link>
            <span className="pbig-track" aria-hidden="true">
              <span className="pbig-bar" style={{ width: `${(deck.cards / top) * 100}%` }} />
            </span>
            <span className="pbig-count">{deck.cards.toLocaleString()}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function DueNow({ dueNow }) {
  const total = dueNow.new + dueNow.learn + dueNow.due;
  return (
    <Panel title="Due today" note={total ? 'What Repetition mode would give you now' : "You're all caught up"}>
      <div className="pdue">
        {[
          ['new', 'New'],
          ['learn', 'Learn'],
          ['due', 'Due'],
        ].map(([key, label]) => (
          <div key={key} className={`pdue-item pdue-item--${key}`}>
            <b>{dueNow[key].toLocaleString()}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <Link className="pstat-link" to={paths.pickDeck('repetition')}>
        Pick a deck to review →
      </Link>
    </Panel>
  );
}

export default function ProfileStats() {
  const state = useLoad(loadStats, 'profile-stats');

  if (state.status === 'loading') return <p className="pstat-message">Loading your study stats…</p>;
  if (state.status === 'error') {
    return (
      <div className="pstat-message" role="alert">
        <p>Couldn't load your study stats. {state.message}</p>
        <button type="button" className="link-button" onClick={state.retry}>
          Try again
        </button>
      </div>
    );
  }

  const { library, history, calendar } = state.data;

  return (
    <div className="pstats">
      <div className="pstat-group">
        <Tile icon="▤" label="Decks" value={library.decks.toLocaleString()} sub={plural(library.subdecks, 'subdeck')} />
        <Tile icon="❐" label="Cards" value={library.cards.toLocaleString()} />
        <Tile icon="★" label="Starred" value={library.starred.toLocaleString()} />
        <Tile
          icon="🔥"
          label="Study streak"
          value={plural(history.currentStreak, 'day')}
          sub={
            history.currentStreak && !history.studiedToday
              ? 'Review today to keep it going'
              : `Best: ${plural(history.bestStreak, 'day')}`
          }
        />
        <Tile icon="✓" label="Reviews today" value={history.reviewsToday.toLocaleString()} sub={`${history.totalReviews.toLocaleString()} all time`} />
        <Tile
          icon="◎"
          label="Accuracy"
          value={history.accuracy30 === null ? '—' : `${history.accuracy30}%`}
          sub={
            history.accuracy === null
              ? 'No reviews yet'
              : `Last 30 days · ${history.accuracy}% all time`
          }
        />
      </div>

      <ActivityCalendar calendar={calendar} reviews30={history.reviews30} />

      <div className="pstat-panels">
        <DueNow dueNow={library.dueNow} />
        <CardProgress progress={library.progress} total={library.cards} />
        <BiggestDecks biggest={library.biggest} />
      </div>
    </div>
  );
}
