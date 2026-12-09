import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import HomePage from './pages/HomePage';
import ManagePage from './pages/ManagePage';
import SearchPage from './pages/SearchPage';
import NotBuiltPage from './pages/NotBuiltPage';
import DeckPage from './pages/DeckPage';
import SubdeckPage from './pages/SubdeckPage';
import FlashcardPage from './pages/FlashcardPage';
import StarredPage from './pages/StarredPage';
import RepetitionPage from './pages/RepetitionPage';
import QuizPage from './pages/QuizPage';
import TypeItOutPage from './pages/TypeItOutPage';
import FrontBackPage from './pages/FrontBackPage';
import AiCardsPage from './pages/AiCardsPage';
import PickDeckPage from './pages/PickDeckPage';
import { afterLoginPath } from './utils/studyModes';
import Layout from './components/Layout';
import Profile from './pages/Profile';
import './pages/LoginPage.css'; // for the loading screen's layout

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [page, setPage] = useState('landing'); // 'landing', 'login' or 'signup'
  // the mode card the visitor clicked on the landing page (for example 'quiz'). After they log
  // in they go straight to that mode instead of the library. null = they used a plain Log in.
  const [wanted, setWanted] = useState(null);

  // On load (and on refresh), ask the server if there is already a session.
  useEffect(() => {
    fetch('/api/users/me', {
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  if (checking) {
    return (
      <main className="login-page">
        <div className="login-form">
          <p>Loading…</p>
        </div>
      </main>
    );
  }

  // Logged in: open the page for the landing page card they clicked, if any. The logged-out
  // screens are not routed, so the address is still "/" here and the router reads the new one.
  function handleLogin(loggedInUser) {
    const target = afterLoginPath(wanted);
    if (target) window.history.replaceState(null, '', target);
    setWanted(null);
    setUser(loggedInUser);
  }

  if (user) {
    function handleLoggedOut() {
      setUser(null);
      setPage('landing');
    }

    // Logged in: every page sits inside the Layout (header on top).
    return (
      <BrowserRouter>
        <Routes>
          <Route element={<Layout user={user} onLogout={handleLoggedOut} />}>
            <Route index element={<HomePage />} />
            <Route path="manage" element={<ManagePage />} />
            <Route path="profile" element={<Profile />} />            
            <Route path="search" element={<SearchPage />} />
            <Route path="decks/:deckId" element={<DeckPage />} />
            <Route path="decks/:deckId/flashcards" element={<FlashcardPage />} />
            <Route path="decks/:deckId/subdecks/:subdeckId" element={<SubdeckPage />} />
            <Route
              path="decks/:deckId/subdecks/:subdeckId/flashcards"
              element={<FlashcardPage />}
            />
            <Route path="flashcards/starred" element={<FlashcardPage />} />
            <Route path="flashcards/starred/repetition" element={<RepetitionPage />} />
            <Route path="flashcards/starred/quiz" element={<QuizPage />} />
            <Route path="flashcards/starred/type-it-out" element={<TypeItOutPage />} />
            <Route path="flashcards/starred/front-and-back" element={<FrontBackPage />} />
            <Route path="ai" element={<AiCardsPage />} />
            <Route path="study/:mode" element={<PickDeckPage />} />
            <Route path="decks/:deckId/ai-cards" element={<AiCardsPage />} />
            <Route path="decks/:deckId/subdecks/:subdeckId/ai-cards" element={<AiCardsPage />} />
            <Route path="decks/:deckId/quiz" element={<QuizPage />} />
            <Route path="decks/:deckId/type-it-out" element={<TypeItOutPage />} />
            <Route path="decks/:deckId/front-and-back" element={<FrontBackPage />} />
            <Route path="decks/:deckId/subdecks/:subdeckId/quiz" element={<QuizPage />} />
            <Route path="decks/:deckId/subdecks/:subdeckId/type-it-out" element={<TypeItOutPage />} />
            <Route path="decks/:deckId/subdecks/:subdeckId/front-and-back" element={<FrontBackPage />} />
            <Route path="starred" element={<StarredPage />} />
            <Route path="decks/:deckId/starred" element={<StarredPage />} />
            <Route path="decks/:deckId/subdecks/:subdeckId/starred" element={<StarredPage />} />
            <Route path="decks/:deckId/repetition" element={<RepetitionPage />} />
            <Route
              path="decks/:deckId/subdecks/:subdeckId/repetition"
              element={<RepetitionPage />}
            />
            <Route
              path="*"
              element={<NotBuiltPage title="Page not found" message="That page doesn't exist." />}
            />
          </Route>
        </Routes>
      </BrowserRouter>
    );
  }

  if (page === 'landing') {
    return (
      <LandingPage
        onLogin={(feature) => {
          setWanted(typeof feature === 'string' ? feature : null);
          setPage('login');
        }}
        onSignup={() => {
          setWanted(null);
          setPage('signup');
        }}
      />
    );
  }

  if (page === 'signup') {
    return (
      <SignupPage onSwitchToLogin={() => setPage('login')} onBack={() => setPage('landing')} />
    );
  }

  return (
    <LoginPage
      onLogin={handleLogin}
      onSwitchToSignup={() => setPage('signup')}
      onBack={() => {
        setWanted(null);
        setPage('landing');
      }}
    />
  );
}