import './app/immersive.js?v=100';

const aiNourParams = new URLSearchParams(location.search);
const aiNourMode = aiNourParams.get('ainour');
const aiNourLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const aiNourEnabled = !aiNourLocal
  || aiNourMode === 'beta'
  || aiNourMode === '1'
  || (aiNourLocal && aiNourMode === 'dev');

import('./ai-nour/contact-receptionist.js?v=12')
  .then((module) => module.mountContactReceptionist())
  .catch((error) => console.warn('Contact forms could not start', error));

if (aiNourEnabled) {
  import('./ai-nour/companion.js?v=185')
    .then((module) => module.mountCompanion())
    .catch((error) => console.warn('Nupa companion could not start', error));
} else {
  document.querySelectorAll('[data-nupa-presentation]').forEach((button) => { button.hidden = true; });
}
