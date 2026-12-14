const directory = new URL('../gallery/', import.meta.url);
async function read(file, options) {
  const response = await fetch(new URL(file, directory), options);
  if (!response.ok) throw Error('Unable to load ' + file + ' (' + response.status + ').');
  return response;
}
export async function loadCatalog() { return (await read('catalog.json', {cache:'no-cache'})).json(); }
export async function loadSource(entry) { return (await read(entry.file)).text(); }
