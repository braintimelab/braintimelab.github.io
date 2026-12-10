const languagePicker = document.querySelector('.language-picker');
if (languagePicker) {
  const trigger = languagePicker.querySelector('summary');
  const closeOutside = event => {
    if (languagePicker.open && !languagePicker.contains(event.target)) languagePicker.open = false;
  };

  document.addEventListener('pointerdown', closeOutside);
  document.addEventListener('focusin', closeOutside);
  languagePicker.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !languagePicker.open) return;
    event.preventDefault();
    languagePicker.open = false;
    trigger.focus();
  });
  for (const link of languagePicker.querySelectorAll('a')) {
    link.addEventListener('click', () => {
      link.hash = window.location.hash;
      languagePicker.open = false;
    });
  }
}
