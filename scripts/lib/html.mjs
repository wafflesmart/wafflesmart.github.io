// HTML escaping for the build scripts.

export function text(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function attr(value) {
  return text(value).replace(/"/g, '&quot;');
}
