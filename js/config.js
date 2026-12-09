// =====================================================================
//  CONFIGURACIÓN — Quant Maintenance - Toledo
//  Pegar aquí los datos de "firebaseConfig" que da la consola de Firebase
//  (Configuración del proyecto > General > Tus apps > Configuración del SDK).
// =====================================================================
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyC0NZZFtvBgWO-bc6ozqMdtcHKW-oHjcek",
  authDomain: "quant-maintenance-toledo.firebaseapp.com",
  projectId: "quant-maintenance-toledo",
  storageBucket: "quant-maintenance-toledo.firebasestorage.app",
  messagingSenderId: "216090374935",
  appId: "1:216090374935:web:551310e9d401533d367d52"
};

// Los usuarios entran con un nombre de usuario corto (ej. "jlumbreras").
// Internamente Firebase necesita un correo: se forma como usuario@DOMINIO.
// No es un correo real y no recibe mensajes. NO cambiar una vez creados usuarios.
export const DOMINIO_USUARIOS = 'toledo-quant.app';

export const APP_NOMBRE = 'Quant Maintenance - Toledo';
export const APP_VERSION = '1.0.0';
