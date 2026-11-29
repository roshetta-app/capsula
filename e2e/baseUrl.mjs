// LR3.2: the only address the browser journeys may open. A test address (preview-<name>) of the
// capsula-app project, https only. The live address (https://capsula-app.pages.dev) and anything
// else is refused, so a journey can never be pointed at the real app by a typing slip.
const TEST_ADDRESS = /^https:\/\/preview-[a-z0-9]([a-z0-9-]{0,18}[a-z0-9])?\.capsula-app\.pages\.dev\/?$/

export function testAddressOrThrow(value) {
  const url = String(value ?? '').trim()
  if (!TEST_ADDRESS.test(url)) {
    throw new Error(
      `The browser journeys only run on a test address such as https://preview-next.capsula-app.pages.dev. Got: "${url}".`
    )
  }
  return url.replace(/\/$/, '')
}
