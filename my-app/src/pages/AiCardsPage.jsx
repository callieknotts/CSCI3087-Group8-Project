import { useState } from 'react';
import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { createCard, createDeck, deleteDeck, generateCardsFromNotes, listCards } from '../api/decksApi';
import TimedProgress from '../components/TimedProgress';
import { useLoad } from '../hooks/useLoad';
import { paths } from '../routes';
import { baselineSeconds, estimateSeconds, formatSeconds, saveSpeed } from '../utils/aiTiming';
import { loadFlashcardSet } from '../utils/loadFlashcardSet';
import { loadDecksWithSubdecks } from '../utils/loadDecks';
import '../components/Button.css';
import './FlashcardPage.css'; // .flash-progress, used by the progress bars
import './AiCardsPage.css';

// AI mode: the user pastes their notes, Gemini (on the server) suggests flashcards, the user
// checks / edits / unticks them, and only the ones they keep are saved. Three steps: Write,
// Review, Add. Routes:
//   /ai                                        stand-alone (the wand in the header): the user
//                                              picks a deck / subdeck, or names a new deck
//   /decks/:deckId/ai-cards                    from the create & edit page: the place is set
//   /decks/:deckId/subdecks/:subdeckId/ai-cards
export const MAX_NOTES_CHARS = 30000; // the server enforces the same limit
export const COUNTS = [5, 10, 20, 30, 50, 75, 100]; // the server's limit is 100 too
const NEW_DECK = 'new'; // the "+ New deck" choice in the deck menu

export default function AiCardsPage() {
  const { deckId } = useParams();
  return deckId ? <AiCardsForDeck /> : <AiCardsStandalone />;
}

// Opened for one deck or subdeck: the cards always go there.
function AiCardsForDeck() {
  const { deckId, subdeckId } = useParams();
  const fromManage = useLocation().state?.from === paths.manage;
  const state = useLoad(() => loadFlashcardSet(deckId, subdeckId), `ai-cards/${deckId}/${subdeckId ?? ''}`);

  if (state.status !== 'ready') return <LoadState state={state} />;

  const set = state.data;
  // new cards go after the ones already directly in this deck / subdeck
  const firstPosition = subdeckId
    ? set.cards.length
    : set.cards.filter((card) => !card.subdeck_id).length;
  // opened from the create / edit page: go back there. Opened any other way: back to the deck.
  const back = fromManage
    ? { to: paths.manageFor(subdeckId ?? deckId), label: 'Create & edit decks', doneLabel: 'Back to creating & editing' }
    : { to: set.backTo, label: set.backLabel, doneLabel: `Go to ${set.backLabel.toLowerCase()}` };

  return (
    <AiCards
      back={back}
      fixed={{ deckId, subdeckId: subdeckId ?? null, name: set.title, firstPosition }}
    />
  );
}

// The wand in the header: a fresh page where the user chooses where the cards go.
function AiCardsStandalone() {
  const state = useLoad(loadDecksWithSubdecks, 'ai-cards/standalone');
  if (state.status !== 'ready') return <LoadState state={state} />;
  return (
    <AiCards
      back={{ to: paths.home, label: 'Library', doneLabel: 'Back to the library' }}
      initialDecks={state.data}
    />
  );
}

function LoadState({ state }) {
  return (
    <main className="ai-page">
      {state.status === 'loading' ? (
        <p className="ai-message">Loading…</p>
      ) : (
        <div className="ai-message" role="alert">
          <p>{state.message}</p>
          <button type="button" className="btn btn-type2" onClick={state.retry}>
            Try again
          </button>{' '}
          <Link className="btn btn-type2" to={paths.home}>
            Back to the library
          </Link>
        </div>
      )}
    </main>
  );
}

function WandIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="ai-wand">
      <path d="M4 20 15 9" />
      <path d="m13.5 7.5 3 3" />
      <path d="M18 2.5v3M16.5 4h3" />
      <path d="M20.5 9v2.5M19.25 10.25h2.5" />
      <path d="M9.5 3v2M8.5 4h2" />
    </svg>
  );
}

const STEPS = [
  { key: 'write', label: 'Write', hint: 'Paste your notes' },
  { key: 'review', label: 'Review', hint: 'Check the cards' },
  { key: 'add', label: 'Add', hint: 'Save to a deck' },
];

function StepIndicator({ current }) {
  const index = STEPS.findIndex((s) => s.key === current);
  return (
    <ol className="ai-steps" aria-label="Steps">
      {STEPS.map((s, i) => {
        const status = i < index ? 'done' : i === index ? 'current' : 'todo';
        return (
          <li key={s.key} className={`ai-step ai-step--${status}`} aria-current={status === 'current' ? 'step' : undefined}>
            <span className="ai-step-dot" aria-hidden="true">
              {status === 'done' ? '✓' : i + 1}
            </span>
            <span className="ai-step-text">
              <strong>{s.label}</strong>
              <small>{s.hint}</small>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// `fixed`: { deckId, subdeckId, name, firstPosition } when the place is already decided.
// `initialDecks`: the user's decks (with subdecks) when they choose the place on this page.
function AiCards({ back, fixed = null, initialDecks = [] }) {
  const { onUnauthorized } = useOutletContext();

  const [step, setStep] = useState('write'); // 'write' | 'generating' | 'review' | 'saving' | 'saved'
  const [notes, setNotes] = useState('');
  const [count, setCount] = useState(10);
  const [drafts, setDrafts] = useState([]); // { id, front, back, keep }
  const [savedCount, setSavedCount] = useState(0);
  const [saveProgress, setSaveProgress] = useState({ done: 0, total: 0 }); // real progress while adding
  const [runEstimate, setRunEstimate] = useState(10); // seconds the current AI run is expected to take
  const [error, setError] = useState('');

  // where the cards go (only chosen on this page when there is no `fixed` place)
  const [decks, setDecks] = useState(initialDecks);
  const [pickDeck, setPickDeck] = useState(initialDecks[0]?.id ?? NEW_DECK);
  const [pickSub, setPickSub] = useState(''); // '' = the deck itself
  const [newName, setNewName] = useState('');
  // the place the current drafts were made for, once known: { deckId, subdeckId, name, firstPosition }
  const [target, setTarget] = useState(fixed);

  const chosenDeck = decks.find((d) => d.id === pickDeck);
  const trimmedName = newName.trim();
  const nameTaken = pickDeck === NEW_DECK && decks.some((d) => d.deckname === trimmedName);
  const placeReady = fixed || (pickDeck === NEW_DECK ? trimmedName && !nameTaken : chosenDeck);

  const tooLong = notes.length > MAX_NOTES_CHARS;
  const canGenerate = notes.trim().length > 0 && !tooLong && step === 'write' && placeReady;

  function fail(err) {
    if (err.status === 401) onUnauthorized();
    else setError(err.message);
  }

  // load a .txt / .md file into the notes box (the text is read in the browser)
  async function onFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setNotes((current) => (current.trim() ? `${current.trimEnd()}\n\n${text}` : text));
      setError('');
    } catch {
      setError('That file could not be read. Try a plain text (.txt or .md) file.');
    }
  }

  // Works out the place chosen on this page. A new deck is created here, because the AI
  // request belongs to a deck. Existing places look up how many cards they already have,
  // so the new cards go after them.
  async function resolvePlace() {
    if (fixed) return { place: fixed, created: false };
    if (pickDeck === NEW_DECK) {
      const deck = await createDeck(trimmedName);
      const added = { ...deck, subdecks: [] };
      setDecks((list) => [...list, added]);
      setPickDeck(deck.id);
      setNewName('');
      return { place: { deckId: deck.id, subdeckId: null, name: deck.deckname, firstPosition: 0 }, created: true };
    }
    const sub = chosenDeck.subdecks.find((s) => s.id === pickSub);
    const cards = await listCards(chosenDeck.id, sub ? sub.id : null);
    const firstPosition = sub ? cards.length : cards.filter((c) => !c.subdeck_id).length;
    return {
      place: { deckId: chosenDeck.id, subdeckId: sub ? sub.id : null, name: sub ? sub.subdeckname : chosenDeck.deckname, firstPosition },
      created: false,
    };
  }

  async function generate() {
    if (step !== 'write' && step !== 'review') return;
    setError('');
    setRunEstimate(estimateSeconds(count, notes.length));
    setStep('generating');

    // "Make different cards" from the review step keeps the same place
    let place = step === 'review' && target ? target : null;
    let created = false;
    try {
      if (!place) ({ place, created } = await resolvePlace());
    } catch (err) {
      fail(err);
      setStep('write');
      return;
    }

    const baseline = baselineSeconds(count, notes.length);
    const started = Date.now();
    try {
      const result = await generateCardsFromNotes(place.deckId, { notes, count });
      saveSpeed((Date.now() - started) / 1000, baseline); // the next estimate learns from this run
      setTarget(place);
      setSavedCount(0);
      setDrafts(result.cards.map((card, i) => ({ id: i, front: card.front, back: card.back, keep: true })));
      setStep('review');
    } catch (err) {
      // don't leave an empty deck behind if the AI could not make anything for it
      if (created) {
        await deleteDeck(place.deckId).catch(() => {});
        setDecks((list) => list.filter((d) => d.id !== place.deckId));
        setPickDeck(NEW_DECK);
        setNewName(place.name);
      }
      fail(err);
      setStep('write');
    }
  }

  const change = (id, fields) =>
    setDrafts((list) => list.map((draft) => (draft.id === id ? { ...draft, ...fields } : draft)));

  const kept = drafts.filter((draft) => draft.keep);
  const complete = kept.filter((draft) => draft.front.trim() && draft.back.trim());
  const hasIncomplete = kept.length !== complete.length;

  // save the kept cards one by one. If one fails, the ones already saved are removed from the
  // list, so pressing the button again only adds the rest (nothing is added twice).
  async function save() {
    if (step !== 'review' || complete.length === 0 || hasIncomplete) return;
    setError('');
    setStep('saving');
    setSaveProgress({ done: 0, total: complete.length });
    let saved = 0;
    for (const draft of complete) {
      try {
        await createCard(target.deckId, {
          front_text: draft.front.trim(),
          back_text: draft.back.trim(),
          front_image: null,
          back_image: null,
          position: target.firstPosition + savedCount + saved,
          subdeck_id: target.subdeckId ?? null,
        });
        saved += 1;
        setSaveProgress({ done: saved, total: complete.length });
        setDrafts((list) => list.filter((d) => d.id !== draft.id));
      } catch (err) {
        setSavedCount((n) => n + saved);
        setStep('review');
        if (err.status === 401) onUnauthorized();
        else setError(`${saved ? `Added ${saved} of ${complete.length}. ` : ''}${err.message}`);
        return;
      }
    }
    setSavedCount((n) => n + saved);
    setStep('saved');
  }

  function startOver() {
    setNotes('');
    setDrafts([]);
    setSavedCount(0);
    setError('');
    if (!fixed) setTarget(null);
    setStep('write');
  }

  const stepKey = step === 'saved' ? 'add' : step === 'review' || step === 'saving' ? 'review' : 'write';
  const placeName = target?.name ?? fixed?.name;

  return (
    <main className="ai-page">
      <Link className="ai-back" to={back.to}>
        ← {back.label}
      </Link>

      <header className="ai-hero">
        <span className="ai-hero-badge">
          <WandIcon />
        </span>
        <div className="ai-hero-text">
          <span className="ai-kicker">AI mode</span>
          <h1>Turn your notes into flashcards</h1>
          <p>
            Paste notes, let the AI draft the cards, then keep the ones you like.
            {fixed && (
              <>
                {' '}
                Cards go into <strong>{fixed.name}</strong>.
              </>
            )}
          </p>
        </div>
      </header>

      <StepIndicator current={stepKey} />

      {error && (
        <p className="ai-error" role="alert">
          {error}
        </p>
      )}

      {stepKey === 'write' && (
        <WriteStep
          generating={step === 'generating'}
          notes={notes}
          setNotes={setNotes}
          tooLong={tooLong}
          count={count}
          setCount={setCount}
          onFile={onFile}
          runEstimate={runEstimate}
          canGenerate={canGenerate}
          onGenerate={generate}
          place={
            fixed ? null : (
              <PlacePicker
                decks={decks}
                disabled={step === 'generating'}
                pickDeck={pickDeck}
                setPickDeck={(id) => {
                  setPickDeck(id);
                  setPickSub('');
                }}
                pickSub={pickSub}
                setPickSub={setPickSub}
                newName={newName}
                setNewName={setNewName}
                nameTaken={nameTaken}
              />
            )
          }
        />
      )}

      {stepKey === 'review' && (
        <ReviewStep
          busy={step === 'saving'}
          placeName={placeName}
          drafts={drafts}
          setDrafts={setDrafts}
          change={change}
          kept={kept}
          complete={complete}
          hasIncomplete={hasIncomplete}
          saveProgress={saveProgress}
          onBack={() => setStep('write')}
          onRegenerate={generate}
          onSave={save}
        />
      )}

      {stepKey === 'add' && (
        <section className="ai-panel ai-done" role="status">
          <span className="ai-done-check" aria-hidden="true">
            ✓
          </span>
          <h2>
            Added {savedCount} {savedCount === 1 ? 'card' : 'cards'} to {placeName}.
          </h2>
          <p>They're ready to study.</p>
          <div className="ai-actions ai-actions--center">
            <Link
              className="btn btn-type1"
              to={
                target.subdeckId
                  ? paths.subdeckFlashcards(target.deckId, target.subdeckId)
                  : paths.deckFlashcards(target.deckId)
              }
            >
              Study them now
            </Link>
            <Link className="btn btn-type2" to={back.to}>
              {back.doneLabel}
            </Link>
            <button type="button" className="btn btn-type2" onClick={startOver}>
              Make more from new notes
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

function PlacePicker({ decks, disabled, pickDeck, setPickDeck, pickSub, setPickSub, newName, setNewName, nameTaken }) {
  const deck = decks.find((d) => d.id === pickDeck);
  return (
    <fieldset className="ai-place" disabled={disabled}>
      <legend>Where should the cards go?</legend>
      <div className="ai-place-row">
        <label className="ai-select">
          Deck
          <select value={pickDeck} onChange={(event) => setPickDeck(event.target.value)}>
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.deckname}
              </option>
            ))}
            <option value={NEW_DECK}>+ New deck…</option>
          </select>
        </label>

        {pickDeck === NEW_DECK ? (
          <label className="ai-select ai-select--grow">
            New deck name
            <input
              type="text"
              value={newName}
              placeholder="e.g. Biology – Cells"
              onChange={(event) => setNewName(event.target.value)}
            />
          </label>
        ) : (
          deck?.subdecks.length > 0 && (
            <label className="ai-select ai-select--grow">
              Subdeck
              <select value={pickSub} onChange={(event) => setPickSub(event.target.value)}>
                <option value="">None (the deck itself)</option>
                {deck.subdecks.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.subdeckname}
                  </option>
                ))}
              </select>
            </label>
          )
        )}
      </div>
      {nameTaken && <p className="ai-field-error">You already have a deck with that name.</p>}
      {pickDeck === NEW_DECK && !nameTaken && (
        <p className="ai-hint">The deck is made when you press Make flashcards.</p>
      )}
    </fieldset>
  );
}

function WriteStep({
  generating,
  notes,
  setNotes,
  tooLong,
  count,
  setCount,
  onFile,
  runEstimate,
  canGenerate,
  onGenerate,
  place,
}) {
  return (
    <section className="ai-panel">
      {place}

      <div className="ai-notes-head">
        <label className="ai-label" htmlFor="ai-notes">
          Your notes
        </label>
        <label className={`ai-file${generating ? ' ai-file--off' : ''}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
            <path d="M14 3v6h6M12 18v-6M9 15l3-3 3 3" />
          </svg>
          Load a text file (.txt, .md)
          <input type="file" accept=".txt,.md,text/plain,text/markdown" disabled={generating} onChange={onFile} />
        </label>
      </div>
      <textarea
        id="ai-notes"
        className="ai-notes"
        rows={12}
        value={notes}
        disabled={generating}
        placeholder="Paste your lecture notes, a textbook section, or a summary…"
        onChange={(event) => setNotes(event.target.value)}
      />
      <p className={`ai-counter${tooLong ? ' ai-counter--over' : ''}`}>
        {notes.length.toLocaleString()} / {MAX_NOTES_CHARS.toLocaleString()} characters
        {tooLong && ' (too long: try one topic at a time)'}
      </p>

      <div className="ai-footer">
        <label className="ai-select">
          Number of cards
          <select value={count} disabled={generating} onChange={(event) => setCount(Number(event.target.value))}>
            {COUNTS.map((n) => (
              <option key={n} value={n}>
                up to {n}
              </option>
            ))}
          </select>
        </label>
        <p className="ai-estimate">
          Estimated time: about {formatSeconds(estimateSeconds(count, notes.length))}
          <small> (a rough guess that improves as you use it)</small>
        </p>
        <button type="button" className="btn btn-type1 ai-go" disabled={!canGenerate} onClick={onGenerate}>
          <WandIcon />
          {generating ? 'Making cards…' : 'Make flashcards'}
        </button>
      </div>

      {generating && (
        <div className="ai-working">
          <TimedProgress estimate={runEstimate} />
          <div className="ai-skeletons" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
      )}

      <p className="ai-privacy">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        Privacy: your notes are sent to Google&apos;s Gemini to make the cards. Don&apos;t paste anything
        private.
      </p>
    </section>
  );
}

function ReviewStep({
  busy,
  placeName,
  drafts,
  setDrafts,
  change,
  kept,
  complete,
  hasIncomplete,
  saveProgress,
  onBack,
  onRegenerate,
  onSave,
}) {
  return (
    <section className="ai-panel">
      <p className="ai-callout">
        <strong>Check the cards before adding them.</strong> The AI can make mistakes. Edit any card,
        or untick the ones you don't want. Nothing is saved until you press Add.
        {placeName && (
          <>
            {' '}
            They'll go into <strong>{placeName}</strong>.
          </>
        )}
      </p>

      {drafts.length === 0 && <p className="ai-message">No cards left to add.</p>}

      {drafts.length > 1 && (
        <div className="ai-bulk">
          <span>
            {kept.length} of {drafts.length} kept
          </span>
          <button
            type="button"
            className="btn btn-type2 ai-small"
            disabled={busy}
            onClick={() => setDrafts((list) => list.map((d) => ({ ...d, keep: true })))}
          >
            Keep all
          </button>
          <button
            type="button"
            className="btn btn-type2 ai-small"
            disabled={busy}
            onClick={() => setDrafts((list) => list.map((d) => ({ ...d, keep: false })))}
          >
            Keep none
          </button>
        </div>
      )}

      <ul className="ai-drafts">
        {drafts.map((draft, i) => (
          <li key={draft.id} className={`ai-draft${draft.keep ? '' : ' ai-draft--off'}`}>
            <label className="ai-keep">
              <input
                type="checkbox"
                checked={draft.keep}
                disabled={busy}
                aria-label={`Keep card ${i + 1}`}
                onChange={(event) => change(draft.id, { keep: event.target.checked })}
              />
              <span className="ai-keep-num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="ai-keep-text" aria-hidden="true">
                {draft.keep ? 'Keeping' : 'Skipped'}
              </span>
            </label>
            <label className="ai-field">
              Front
              <textarea
                rows={2}
                value={draft.front}
                disabled={busy || !draft.keep}
                onChange={(event) => change(draft.id, { front: event.target.value })}
              />
            </label>
            <label className="ai-field">
              Back
              <textarea
                rows={2}
                value={draft.back}
                disabled={busy || !draft.keep}
                onChange={(event) => change(draft.id, { back: event.target.value })}
              />
            </label>
          </li>
        ))}
      </ul>

      {busy && (
        <div className="ai-progress">
          <div
            className="flash-progress"
            role="progressbar"
            aria-label="Adding cards"
            aria-valuemin={0}
            aria-valuemax={saveProgress.total}
            aria-valuenow={saveProgress.done}
          >
            <span style={{ width: `${(saveProgress.done / Math.max(1, saveProgress.total)) * 100}%` }} />
          </div>
          <p className="ai-progress-text">
            Adding {saveProgress.done} of {saveProgress.total} cards…
          </p>
        </div>
      )}

      {hasIncomplete && (
        <p className="ai-field-error" role="status">
          Fill in both sides of every card you keep, or untick it.
        </p>
      )}

      <div className="ai-actions ai-actions--sticky">
        <button type="button" className="btn btn-type2" disabled={busy} onClick={onBack}>
          ← Edit notes
        </button>
        <button type="button" className="btn btn-type2" disabled={busy} onClick={onRegenerate}>
          Make different cards
        </button>
        <button
          type="button"
          className="btn btn-type1 ai-add"
          disabled={busy || complete.length === 0 || hasIncomplete}
          onClick={onSave}
        >
          {busy ? 'Adding…' : `Add ${complete.length} ${complete.length === 1 ? 'card' : 'cards'}`}
        </button>
      </div>
    </section>
  );
}
