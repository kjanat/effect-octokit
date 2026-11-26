const dialog = document.querySelector<HTMLDialogElement>('#film');
const film = dialog?.querySelector('video');
if (dialog && film) {
	document.querySelector('#watch')?.addEventListener('click', () => {
		dialog.showModal();
		film.currentTime = 0;
		void film.play().catch(() => {});
	});
	document.querySelector('#close')?.addEventListener('click', () => dialog.close());
	dialog.addEventListener('close', () => film.pause());
}
