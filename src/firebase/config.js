// Mavjud importlar buzilmasligi uchun yagona Firebase nusxasi src/firebase.js dan qayta eksport qilinadi.
export {
  app,
  auth,
  db,
  firebaseConfig,
  firebaseReady,
  functions,
  googleProvider,
  missingFirebaseKeys
} from "../firebase.js";
