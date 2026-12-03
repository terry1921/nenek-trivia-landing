import * as basicLightbox from 'basiclightbox';
import './index.scss';

const deletionPage = document.querySelector('[data-account-deletion]');
if (deletionPage) {
  import(/* webpackChunkName: "account-deletion" */ './account-deletion.mjs')
    .then(({ mountAccountDeletion }) => mountAccountDeletion(deletionPage))
    .catch(() => {
      deletionPage.querySelector('[data-deletion-controls]').hidden = true;
      deletionPage.querySelector('[data-deletion-status]').textContent =
        'El servicio de eliminación no está disponible. Recarga la página o solicita ayuda por correo.';
    });
}

document.querySelectorAll('.app__screenshots-list .lightbox').forEach((link) => {
  link.addEventListener('click', (event) => {
    event.preventDefault();

    const sourceImage = link.querySelector('img');
    const preview = document.createElement('img');
    preview.src = link.href;
    preview.alt = sourceImage ? sourceImage.alt : '';

    basicLightbox.create(preview, { closable: true }).show();
  });
});
