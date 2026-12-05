/* Firebase web config for the browser build (Firebase Hosting + AI Logic).
   These values are public identifiers, not secrets: Firebase web config is meant
   to be shipped to the browser. Leave apiKey as REPLACE_ME to use the Python
   server (/api/analyze) instead. */
window.RUKO_FIREBASE = {
  model: "gemini-3.8-flash",
  config: {
    apiKey: "REPLACE_ME",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: "",
  },
};
