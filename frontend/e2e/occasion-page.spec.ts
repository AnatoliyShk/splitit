import { expect, test, type Page } from '@playwright/test'
import { mockMedia } from './fixtures/panel'
import { makeOccasion, mockApi, USER } from './fixtures/user'

const detail = {
  ...makeOccasion(21, 'Pottery Class', 4, {
    attendees_count: 3,
    tags: ['crafts'],
    description: 'Throw your first bowl.\nAprons provided.',
  }),
  main_image: '/media/occasions/21/main.png',
  gallery: ['/media/occasions/21/one.png', '/media/occasions/21/two.png'],
  is_going: false,
}

const detailUrl = 'GET /api/occasions/21/'

function json(body: unknown, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

async function open(page: Page, body: unknown, status = 200) {
  await mockMedia(page)
  const mock = await mockApi(page, {
    user: USER,
    handlers: { [detailUrl]: (route) => route.fulfill(json(body, status)) },
  })
  await page.goto('/occasions/21')
  return mock
}

test('redirects to the login page when logged out', async ({ page }) => {
  await mockApi(page, { user: null })
  await page.goto('/occasions/21')
  await expect(page).toHaveURL(/\/login$/)
})

test('shows the occasion with its main image and details', async ({ page }) => {
  await open(page, detail)

  const article = page.getByRole('article', { name: 'Pottery Class' })
  await expect(page.getByRole('heading', { level: 1, name: 'Pottery Class' })).toBeVisible()
  await expect(article.locator('img.occasion-hero')).toHaveAttribute('src', '/media/occasions/21/main.png')
  await expect(article.getByText('crafts', { exact: true })).toBeVisible()
  // The whole description, line breaks kept
  await expect(article.getByText(/Throw your first bowl\.\s+Aprons provided\./)).toBeVisible()
  await expect(article).toContainText('3 people are going')
  await expect(article.getByText("You're going", { exact: true })).toHaveCount(0)
  await expect(page).toHaveTitle('Pottery Class · Splitit')
})

test('shows the gallery in order, each photo opening full size', async ({ page }) => {
  await open(page, detail)

  const gallery = page.getByRole('region', { name: 'Gallery' })
  const photos = gallery.getByRole('img')
  await expect(photos).toHaveCount(2)
  await expect(photos.nth(0)).toHaveAccessibleName('Pottery Class, photo 1 of 2')
  await expect(photos.nth(1)).toHaveAttribute('src', '/media/occasions/21/two.png')
  const link = gallery.getByRole('link', { name: 'Pottery Class, photo 1 of 2' })
  await expect(link).toHaveAttribute('href', '/media/occasions/21/one.png')
  await expect(link).toHaveAttribute('target', '_blank')
})

test('leaves out the image and gallery when there are none', async ({ page }) => {
  await open(page, { ...detail, main_image: null, gallery: [] })
  await expect(page.getByRole('heading', { level: 1, name: 'Pottery Class' })).toBeVisible()
  await expect(page.getByRole('img')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Gallery' })).toHaveCount(0)
})

test('says when the user is going and when it was cancelled', async ({ page }) => {
  await open(page, { ...detail, is_going: true, cancelled_at: '2026-01-01T00:00:00Z' })
  const article = page.getByRole('article', { name: 'Pottery Class' })
  await expect(article.getByText("You're going", { exact: true })).toBeVisible()
  await expect(article.getByText('Cancelled', { exact: true })).toBeVisible()
})

test('words a lone attendee and an empty occasion', async ({ page }) => {
  await open(page, { ...detail, attendees_count: 1 })
  await expect(page.getByText('1 person is going')).toBeVisible()
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await open(page, { ...detail, attendees_count: 0 })
  await expect(page.getByText('Nobody is going yet')).toBeVisible()
})

test('an unknown occasion shows a not-found message', async ({ page }) => {
  await open(page, { detail: 'No Occasion matches the given query.' }, 404)
  await expect(page.getByRole('alert')).toHaveText("This occasion doesn't exist or was deleted.")
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(0)
})

test('opened directly, the back link goes to Explore', async ({ page }) => {
  await open(page, detail)
  await expect(page.getByRole('main').getByRole('link', { name: 'Explore' })).toHaveAttribute('href', '/explore')
})

test('clicking an Explore card opens the occasion, and Back returns', async ({ page }) => {
  await mockMedia(page)
  await mockApi(page, {
    user: USER,
    explore: [makeOccasion(21, 'Pottery Class', 4, { main_image: '/media/occasions/21/main.png' })],
    handlers: { [detailUrl]: (route) => route.fulfill(json(detail)) },
  })
  await page.goto('/explore')
  const card = page.getByRole('article', { name: 'Pottery Class' })
  await expect(card.locator('img.explore-image')).toHaveAttribute('src', '/media/occasions/21/main.png')

  // The title link's overlay covers the card, so a click near the top (on the image) opens it too
  await card.click({ position: { x: 60, y: 60 } })
  await expect(page).toHaveURL(/\/occasions\/21$/)
  await expect(page.getByRole('region', { name: 'Gallery' })).toBeVisible()

  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/explore$/)
})

test('a profile row links to the occasion and shows its main image', async ({ page }) => {
  await mockMedia(page)
  await mockApi(page, {
    user: USER,
    connections: [],
    occasions: [
      makeOccasion(21, 'Pottery Class', 4, { main_image: '/media/occasions/21/main.png' }),
      makeOccasion(22, 'Hike Day', 6),
    ],
    handlers: { [detailUrl]: (route) => route.fulfill(json(detail)) },
  })
  await page.goto('/profile')

  const rows = page.getByRole('region', { name: 'Your occasions' }).getByRole('listitem').getByRole('link')
  await expect(rows.nth(0).locator('img.occasion-thumb')).toHaveAttribute('src', '/media/occasions/21/main.png')
  // Without an image the row keeps its date badge
  await expect(rows.nth(1).locator('img')).toHaveCount(0)
  await expect(rows.nth(1).locator('.occasion-date')).toBeVisible()

  await rows.nth(0).click()
  await expect(page).toHaveURL(/\/occasions\/21$/)
})

test.describe('leaving', () => {
  const DAY = 24 * 60 * 60 * 1000
  // Going to an occasion 10 days away: it may be left until 6 days before it starts
  const tripStart = Date.now() + 10 * DAY
  const goingDetail = {
    ...detail,
    start_datetime: new Date(tripStart).toISOString(),
    end_datetime: null,
    is_going: true,
    leave_until: new Date(tripStart - 6 * DAY).toISOString(),
  }

  async function openGoing(page: Page, leaveStatus = 204, leaveBody?: unknown) {
    await mockMedia(page)
    return mockApi(page, {
      user: USER,
      explore: [],
      handlers: {
        [detailUrl]: (route) => route.fulfill(json(goingDetail)),
        'POST /api/occasions/21/leave/': (route) =>
          route.fulfill(leaveBody === undefined ? { status: leaveStatus } : json(leaveBody, leaveStatus)),
      },
    })
  }

  test('asks first, then leaves and goes back to Explore', async ({ page }) => {
    const mock = await openGoing(page)
    await page.goto('/occasions/21')
    const section = page.getByRole('region', { name: 'Changed your plans?' })
    await section.getByRole('button', { name: 'Leave occasion' }).click()
    // The first click only asks; Stay puts the button back
    expect(mock.requests).not.toContain('POST /api/occasions/21/leave/')
    await section.getByRole('button', { name: 'Stay' }).click()
    await section.getByRole('button', { name: 'Leave occasion' }).click()
    await section.getByRole('button', { name: 'Yes, leave it' }).click()
    await expect(page).toHaveURL(/\/explore$/)
    expect(mock.requests).toContain('POST /api/occasions/21/leave/')
  })

  test('is not offered once the deadline has passed or for the creator', async ({ page }) => {
    await mockMedia(page)
    await mockApi(page, {
      user: USER,
      handlers: {
        [detailUrl]: (route) =>
          route.fulfill(json({ ...goingDetail, leave_until: new Date(Date.now() - DAY).toISOString() })),
      },
    })
    await page.goto('/occasions/21')
    await expect(page.getByRole('heading', { name: "You're going to this occasion" })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Leave occasion' })).toHaveCount(0)

    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await open(page, { ...goingDetail, is_mine: true, leave_until: null })
    await expect(page.getByRole('button', { name: 'Cancel occasion' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Leave occasion' })).toHaveCount(0)
  })

  test('shows why the server refused', async ({ page }) => {
    await openGoing(page, 400, { detail: 'You can only leave an occasion more than 6 days before it starts.' })
    await page.goto('/occasions/21')
    await page.getByRole('button', { name: 'Leave occasion' }).click()
    await page.getByRole('button', { name: 'Yes, leave it' }).click()
    await expect(page.getByRole('alert')).toHaveText('You can only leave an occasion more than 6 days before it starts.')
    await expect(page).toHaveURL(/\/occasions\/21$/)
  })
})
