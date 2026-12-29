// A tab opened before install can still be reached through a toolbar or shortcut gesture.
export async function messagePage(tabId, message) {
  const send = () => chrome.tabs.sendMessage(tabId, message, { frameId: 0 });
  try {
    return await send();
  } catch (error) {
    if (!error.message.includes('Receiving end does not exist')) throw error;
    await chrome.scripting.executeScript({
      target: { tabId },
      files: chrome.runtime.getManifest().content_scripts[0].js,
    });
    return send();
  }
}
