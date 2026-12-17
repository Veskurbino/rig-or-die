// Rig or Die leaderboard. This file is public. Never put a Supabase service-role key here.
// Leave the strings empty on GitHub Pages until a cloud board is ready:
//   both Supabase fields set  -> scores table via the Supabase REST API
//   API_BASE_URL set           -> that origin's /api/scores
//   all empty on GitHub Pages  -> this browser's local board (no network)
//   all empty on the Node app  -> same-origin /api/scores
window.RIG_LEADERBOARD = {
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
  API_BASE_URL: "",
};
