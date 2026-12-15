const formatter = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: 'UTC',
})
export const utcTime = (value: string) =>
  formatter.format(new Date(value)) + ' UTC'
