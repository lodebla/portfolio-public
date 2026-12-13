// No backend: the form writes the email for the visitor and hands it to their mail app.
// Without this script the browser falls back to the form's own mailto: action.
const form = document.querySelector('form[data-mail]');

if (form) {
  const status = form.querySelector('[role="status"]');
  const sender = form.querySelector('[autocomplete="name"]');
  const service = new URLSearchParams(location.search).get('service');
  const option = [...form.querySelectorAll('[data-service]')].find(item => item.dataset.service === service);
  if (option) option.selected = true;

  const select = form.querySelector('select');
  const languages = document.querySelectorAll('a[hreflang]');
  function syncService() {
    const choice = select.selectedOptions[0].dataset.service;
    for (const link of languages) link.search = `?service=${choice}`;
  }
  select.addEventListener('change', syncService);
  syncService();

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const lines = [];
    for (const field of form.elements) {
      if (field.name && field.value.trim()) lines.push(`${field.name}: ${field.value.trim()}`);
    }
    const subject = `${form.dataset.subject} · ${sender.value.trim()}`;
    window.location.href = `mailto:${form.dataset.mail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
    status.textContent = form.dataset.sent;
  });
}
