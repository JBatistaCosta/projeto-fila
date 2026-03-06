// src/config/firebase.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { initializeFirestore } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-storage.js";
import { getFunctions } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

const firebaseConfig = {
    // ... Mantém as chaves/configuração aqui ...
    apiKey: "AIzaSyB7vn_hqxOIbdi3NjF54_l_wUdHR166wxY",
    authDomain: "fila-atendimento-472912.firebaseapp.com",
    projectId: "fila-atendimento-472912",
    storageBucket: "fila-atendimento-472912.firebasestorage.app",
    messagingSenderId: "3576032082",
    appId: "1:3576032082:web:82a9beeef02344889da88b",
    measurementId: "G-MWVSPQWQBJ"
};

export const app = initializeApp(firebaseConfig);

// Exportar para usar nos outros arquivos
export const db = initializeFirestore(app, { experimentalForceLongPolling: true });
export const auth = getAuth(app);
export const storage = getStorage(app);
export const functions = getFunctions(app);