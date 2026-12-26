import { describe, expect, it } from 'vitest'
import { redactWpConfigOutput, WP_CONFIG_OUTPUT_HIDDEN } from './wp-config-secret-redaction'

const redact = (command: string, output: string) => redactWpConfigOutput(command.split(' '), output)

describe('redactWpConfigOutput', () => {
  it('masks a single secret constant and leaves others', () => {
    expect(redact('config get DB_PASSWORD', 'hunter2\n')).toBe('***')
    expect(redact('--skip-plugins config get NONCE_SALT', 'x|,y')).toBe('***')
    expect(redact('config get DB_NAME', 'acme\n')).toBe('acme\n')
  })

  it.each([
    ['config list', 'DB_NAME\tacme\tconstant\nDB_PASSWORD\thunter2\tconstant'],
    ['config get', 'DB_NAME\tacme\tconstant\nDB_PASSWORD\thunter2\tconstant'],
    [
      'config list --format=table',
      '| DB_NAME | acme | constant |\n| AUTH_KEY | hunter2 | constant |'
    ],
    ['config list --format=csv', 'DB_NAME,acme,constant\nAUTH_SALT,"a,hunter2",constant'],
    ['config list --format=dotenv', "DB_NAME='acme'\nSTRIPE_SECRET='hunter2'"],
    [
      'config list --format=json',
      '[{"name":"DB_NAME","value":"acme"},{"name":"DB_PASSWORD","value":"hunter2"}]'
    ]
  ])('masks secret rows only in `%s`', (command, output) => {
    const redacted = redact(command, output)
    expect(redacted).not.toContain('hunter2')
    expect(redacted).toContain('acme')
  })

  it('masks every line of a multi-line key', () => {
    const output =
      'JWT_PRIVATE_KEY\t-----BEGIN\nMIIEhunter2==\n-----END\tconstant\nDB_NAME\tacme\tconstant'
    expect(redact('config list', output)).toBe('JWT_PRIVATE_KEY\t***\nDB_NAME\tacme\tconstant')
  })

  it.each(['--fields=value', '--field=value', '--format=yaml', '--format=ids'])(
    'hides everything when %s would separate names from values',
    (flag) => {
      expect(redact(`config list ${flag}`, 'hunter2')).toBe(WP_CONFIG_OUTPUT_HIDDEN)
    }
  )

  it('leaves other commands alone', () => {
    expect(redact('option get auth_key', 'x')).toBe('x')
    expect(redact('config path', '/srv/wp-config.php')).toBe('/srv/wp-config.php')
  })
})
