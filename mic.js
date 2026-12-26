document.getElementById('grant').addEventListener('click', async () => {
  const result = document.getElementById('result');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach(track => track.stop());
    result.textContent = 'Microphone access granted. Close this tab and try Dictate in the side panel.';
  } catch (error) {
    result.textContent = 'Microphone unavailable: ' + error.message;
  }
});
