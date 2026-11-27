/* Steadfast Health: what changed, newest first. Shown on whats-new.html. Plain words, one line per change.
   Add a release at the top each time a change goes live. */
(function (root) {
  'use strict';
  var HT = root.HT = root.HT || {};
  HT.RELEASES = [
    { date: '2026-11-27', title: 'Send your shopping list to Bring!, with quantum-safe encryption', items: [
      'Send to Bring! on the Shopping page puts the checked items, or the whole list, on your own Bring! list in one tap, each with its amount.',
      'Each person connects their own Bring! account once. Pick which of your Bring! lists it goes to, or disconnect any time, which deletes the saved sign-in.',
      'Quantum-safe encryption: your Bring! sign-in is stored encrypted with AES-256-GCM, the cipher the NSA’s quantum-safe suite (CNSA 2.0) names for stored data. A quantum computer cannot break it, because it only halves a 256-bit key’s strength at best.',
      'The key that unlocks it lives only on the server, never in the database or the code. Each sign-in is tied to its own account, so it will not open anywhere else. No browser can read it back, yours included.',
      'Visits to the site are now counted with Cloudflare Web Analytics, which uses no cookies and collects no personal information.'
    ] },
    { date: '2026-11-18', title: 'Fix a missed day, and sign in with a code', items: [
      'Log any past day: a day bar on the Log page (◀ ▶, Today) and a banner so nothing lands on the wrong day. Walks, rides and other training can be edited, not only deleted.',
      'Sign in or create an account with a 6-digit code sent by email from steadfasthealth.org. There are no passwords.',
      'AI setup: keys from Google Gemini in its newer format are recognized, and only models that can hold a conversation are offered.',
      'The daily blog post tells the day as a story: getting better, and bringing others along with a suite of free tools.',
      'The Gym ACE import was removed; the workout log is the one place lifts are kept. Sets brought in earlier stay.'
    ] },
    { date: '2026-11-17', title: 'Open to everyone', items: [
      'Anyone can create a free account. Each account sees only its own data.',
      'An AI coach, kitchen helper and My Code builder, on your own AI key, or skip them.',
      'Five diets with 48 new recipes, and a shopping list for one or more planned weeks.',
      'Training beyond weights (walks, rides, swims, classes, sports) and an exercise library with starter routines.',
      'The Log page sets sets and reps from the exercise, with a big rest countdown and a volume for the beeps.',
      'The shared Homestead Ready colors, with a dark mode.'
    ] },
    { date: '2026-11-16', title: 'A faster workout log', items: [
      'Steppers, one-tap sets, edit any set, and rest timers that start on their own.',
      'A daily check-in with water and protein goals.'
    ] },
    { date: '2026-11-14', title: 'On the web', items: [
      'The app moved to the web, works on a phone like an app, and keeps your data in your own account.'
    ] }
  ];
})(this);
