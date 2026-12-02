const frenchTemplate = document.querySelector('#reading-fr');
const englishMain = document.querySelector('#reading-main')?.cloneNode(true);

function renderLocale(locale) {
  const current = document.querySelector('#reading-main');
  if (!current) return;
  if (locale === 'fr' && frenchTemplate?.content.firstElementChild) {
    current.replaceWith(frenchTemplate.content.firstElementChild.cloneNode(true));
  } else if (englishMain) {
    current.replaceWith(englishMain.cloneNode(true));
  }
}

renderLocale(document.documentElement.dataset.siteLocale);
document.addEventListener('site:locale-change', event => {
  renderLocale(event.detail?.locale || document.documentElement.dataset.siteLocale);
});
