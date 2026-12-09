import { useState } from 'react';
import { Link, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { createCard, generateCardsFromNotes } from '../api/decksApi';
import StudyFrame from '../components/StudyFrame';
import TimedProgress from '../components/TimedProgress';
import { useLoad } from '../hooks/useLoad';
import { paths } from '../routes';
import { baselineSeconds, estimateSeconds, formatSeconds, saveSpeed } from '../utils/aiTiming';
import { loadFlashcardSet } from '../utils/loadFlashcardSet';
import './AiCardsPage.css';

// AI cards: the user pastes their notes, Gemini (on the server) suggests flashcards, the user
// checks / edits / unticks them, and only the ones they keep are saved. Routes:
//   /decks/:deckId/ai-cards   /decks/:deckId/subdecks/:subdeckId/ai-cards
export const MAX_NOTES_CHARS = 30000; // the server enforces the same limit
export const COUNTS = [5, 10, 20, 30, 50, 75, 100]; // the server's limit is 100 too

export default function AiCardsPage() {
  const { deckId, subdeckId } = useParams();
  const state = useLoad(() => loadFlashcardSet(deckId, subdeckId), `ai-cards/${deckId}/${subdeckId ?? ''}`);

  if (state.status === 'loading') {
    return (
      <main className="flash">
        <p className="flash-message">Loading…</p>
      </main>
    );
  }
  if (state.status === 'error') {
    return (
      <main className="flash">
        <div className="flash-message" role="alert">
          <p>{state.message}</p>
          <button type="button" className="btn btn-type2" onClick={state.retry}>
            Try again
          </button>{' '}
          <Link className="btn btn-type2" to={paths.home}>
            Back to the library
          </Link>
        </div>
      </main>
    );
  }

  return <AiCards set={state.data} deckId={deckId} subdeckId={subdeckId} />;
}

function AiCards({ set, deckId, subdeckId }) {
  const { onUnauthorized } = useOutletContext();
  const { title, cards } = set;
  // opened from the create / edit page: go back there. Opened any other way: back to the deck.
  const fromManage = useLocation().state?.from === paths.manage;
  const backTo = fromManage ? paths.manageFor(subdeckId ?? deckId) : set.backTo;
  const backLabel = fromManage ? 'Create & edit decks' : set.backLabel;
  // new cards go after the ones already directly in this deck / subdeck
  const firstPosition = subdeckId ? cards.length : cards.filter((card) => !card.subdeck_id).length;

  const [step, setStep] = useState('write'); // 'write' | 'generating' | 'review' | 'saving' | 'saved'
  const [notes, setNotes] = useState('');
  const [count, setCount] = useState(10);
  const [drafts, setDrafts] = useState([]); // { id, front, back, keep }
  const [savedCount, setSavedCount] = useState(0);
  const [saveProgress, setSaveProgress] = useState({ done: 0, total: 0 }); // real progress while adding
  const [runEstimate, setRunEstimate] = useState(10); // seconds the current AI run is expected to take
  const [error, setError] = useState('');

  const tooLong = notes.length > MAX_NOTES_CHARS;
  const canGenerate = notes.trim().length > 0 && !tooLong && step === 'write';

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

  async function generate() {
    if (step !== 'write' && step !== 'review') return;
    setError('');
    setRunEstimate(estimateSeconds(count, notes.length));
    setStep('generating');
    const baseline = baselineSeconds(count, notes.length);
    const started = Date.now();
    try {
      const result = await generateCardsFromNotes(deckId, { notes, count });
      saveSpeed((Date.now() - started) / 1000, baseline); // the next estimate learns from this run
      setDrafts(result.cards.map((card, i) => ({ id: i, front: card.front, back: card.back, keep: true })));
      setStep('review');
    } catch (err) {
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
        await createCard(deckId, {
          front_text: draft.front.trim(),
          back_text: draft.back.trim(),
          front_image: null,
          back_image: null,
          position: firstPosition + savedCount + saved,
          subdeck_id: subdeckId ?? null,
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

  const frame = (children) => (
    <StudyFrame backTo={backTo} backLabel={backLabel} title={title} modeName="AI cards">
      {children}
    </StudyFrame>
  );

  if (step === 'saved') {
    return frame(
      <div className="flash-message" role="status">
        <p>
          <strong>
            Added {savedCount} {savedCount === 1 ? 'card' : 'cards'} to {title}.
          </strong>
        </p>
        <Link className="btn btn-type1" to={backTo}>
          {fromManage ? 'Back to creating & editing' : `Go to ${backLabel.toLowerCase()}`}
        </Link>{' '}
        <button
          type="button"
          className="btn btn-type2"
          onClick={() => {
            setNotes('');
            setDrafts([]);
            setSavedCount(0);
            setStep('write');
          }}
        >
          Make more from new notes
        </button>
      </div>,
    );
  }

  if (step === 'review' || step === 'saving') {
    const busy = step === 'saving';
    return frame(
      <>
        <p className="study-note">
          <strong>Check the cards before adding them.</strong> The AI can make mistakes. Edit any
          card, or untick the ones you don't want. Nothing is saved until you press Add.
        </p>

        {drafts.length === 0 && <p className="flash-message">No cards left to add.</p>}

        {drafts.length > 1 && (
          <div className="ai-bulk">
            <span>
              {kept.length} of {drafts.length} kept
            </span>
            <button
              type="button"
              className="btn btn-type2 study-tool"
              disabled={busy}
              onClick={() => setDrafts((list) => list.map((d) => ({ ...d, keep: true })))}
            >
              Keep all
            </button>
            <button
              type="button"
              className="btn btn-type2 study-tool"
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
                  onChange={(event) => change(draft.id, { keep: event.target.checked })}
                />
                Keep card {i + 1}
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
                  rows={3}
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
          <p className="type-warning" role="status">
            Fill in both sides of every card you keep, or untick it.
          </p>
        )}
        {error && (
          <p className="flash-message" role="alert">
            {error}
          </p>
        )}

        <div className="study-actions">
          <button type="button" className="btn btn-type2" disabled={busy} onClick={() => setStep('write')}>
            ← Edit notes
          </button>
          <button type="button" className="btn btn-type2" disabled={busy} onClick={generate}>
            Make different cards
          </button>
          <button
            type="button"
            className="btn btn-type1"
            disabled={busy || complete.length === 0 || hasIncomplete}
            onClick={save}
          >
            {busy ? 'Adding…' : `Add ${complete.length} ${complete.length === 1 ? 'card' : 'cards'}`}
          </button>
        </div>
      </>,
    );
  }

  const generating = step === 'generating';
  return frame(
    <>
      <p className="study-note">
        Paste your notes and the AI will suggest flashcards from them. You can edit them before
        anything is added.
        <br />
        <small>
          Privacy: your notes are sent to Google&apos;s Gemini to make the cards. Don&apos;t paste
          anything private.
        </small>
      </p>

      <label className="type-label" htmlFor="ai-notes">
        Your notes
      </label>
      <textarea
        id="ai-notes"
        className="ai-notes"
        rows={12}
        value={notes}
        disabled={generating}
        placeholder="Paste your notes here…"
        onChange={(event) => setNotes(event.target.value)}
      />
      <p className={`ai-counter${tooLong ? ' ai-counter--over' : ''}`}>
        {notes.length.toLocaleString()} / {MAX_NOTES_CHARS.toLocaleString()} characters
        {tooLong && ' (too long: try one topic at a time)'}
      </p>

      <div className="ai-options">
        <label className="ai-file">
          Or load a text file (.txt, .md)
          <input type="file" accept=".txt,.md,text/plain,text/markdown" disabled={generating} onChange={onFile} />
        </label>
        <label className="ai-count">
          Number of cards
          <select value={count} disabled={generating} onChange={(event) => setCount(Number(event.target.value))}>
            {COUNTS.map((n) => (
              <option key={n} value={n}>
                up to {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="ai-estimate">
        Estimated time: about {formatSeconds(estimateSeconds(count, notes.length))} (a rough guess that
        improves as you use it).
      </p>

      {generating && <TimedProgress estimate={runEstimate} />}

      {error && (
        <p className="flash-message" role="alert">
          {error}
        </p>
      )}

      <div className="study-actions">
        <button type="button" className="btn btn-type1" disabled={!canGenerate} onClick={generate}>
          {generating ? 'Making cards…' : 'Make flashcards'}
        </button>
      </div>
    </>,
  );
}
