import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { expect, it } from 'vitest'
import JsonEditor from '../JsonEditor.vue'
import { compareLines } from '@/resource/diff'

it('highlights and formats nested Unicode JSON while retaining invalid drafts', async () => {
  const value = ref(
    '{"items":[false,0,{"label":"工作區","data":"' + 'a'.repeat(2048) + '"}]}'
  )
  const original = JSON.parse(value.value)
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp(
    defineComponent(
      () => () =>
        h(JsonEditor, {
          label: 'Payload',
          modelValue: value.value,
          'onUpdate:modelValue': (next: string) => {
            value.value = next
          },
        })
    )
  )
  app.mount(root)
  try {
    expect(root.querySelector('.json-token-key')?.textContent).toBe('"items"')
    root.querySelector('button')?.click()
    await nextTick()
    expect(JSON.parse(value.value)).toEqual(original)
    expect(value.value).toContain('\n')
    value.value = '{\n  "items": '
    await nextTick()
    root.querySelector('button')?.click()
    await nextTick()
    expect(value.value).toBe('{\n  "items": ')
    expect(root.querySelector('[role="alert"]')?.textContent).toContain(
      'line 2'
    )
  } finally {
    app.unmount()
    root.remove()
  }
})

it('aligns shared lines and labels additions and removals, including large input', () => {
  const rows = compareLines(
    ['{', '  "nested": false', '}'],
    ['{', '  "nested": 0,', '  "next": true', '}']
  )
  expect(rows[0].before?.kind).toBe('same')
  expect(
    rows.flatMap((row) =>
      row.before?.kind === 'removed' ? [row.before.text] : []
    )
  ).toEqual(['  "nested": false'])
  expect(
    rows.flatMap((row) => (row.after?.kind === 'added' ? [row.after.text] : []))
  ).toEqual(['  "nested": 0,', '  "next": true'])
  const many = Array.from({ length: 600 }, (_, index) => String(index))
  const large = compareLines(many, [...many.slice(0, 599), 'new'])
  expect(
    large.slice(-2).map((row) => row.before?.kind || row.after?.kind)
  ).toEqual(['removed', 'added'])
  expect(compareLines([], ['first'])[0].after?.kind).toBe('added')
  expect(compareLines(['first'], [])[0].before?.kind).toBe('removed')
})
