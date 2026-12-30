// Un seul projet, deux applications. APPLI=livreur choisit l'application livreur (voir scripts/lancer.cjs).
const livreur = process.env.APPLI === 'livreur';
module.exports = ({ config }) => ({
  ...config,
  ...(livreur && { name: 'Teranga Food Livreur', slug: 'teranga-food-livreur', scheme: 'terangafoodlivreur', icon: './assets/icon-livreur.png', android: { ...config.android, adaptiveIcon: { backgroundColor: '#F18D1B', foregroundImage: './assets/icon-livreur-android.png' } }, web: { ...config.web, favicon: './assets/favicon-livreur.png' } }),
  experiments: { ...config.experiments, ...(process.env.CHEMIN_SITE && { baseUrl: process.env.CHEMIN_SITE }) },
  plugins: [...config.plugins.map((p) => (p === 'expo-router' ? ['expo-router', { root: livreur ? './src/livreur' : './src/app' }] : p)), ['expo-camera', { cameraPermission: 'Teranga Food utilise l’appareil photo pour lire le QR code du client.', microphonePermission: false, recordAudioAndroid: false }], ['expo-image-picker', { photosPermission: 'Teranga Food utilise vos photos pour vérifier vos documents.', cameraPermission: 'Teranga Food utilise l’appareil photo pour vérifier vos documents.', microphonePermission: false }]],
});
