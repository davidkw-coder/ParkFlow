import { pool } from '../src/config/db.js';
import { hashPassword, isStrongPassword } from '../src/utils/passwordUtils.js';

let skipNextLineFeed = false;

function prompt(label, hidden = false) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    return Promise.reject(new Error('Run this command in an interactive terminal.'));
  }

  process.stdout.write(label);
  process.stdin.setEncoding('utf8');
  process.stdin.setRawMode(true);
  process.stdin.resume();

  return new Promise((resolve, reject) => {
    let value = '';
    const finish = () => {
      process.stdin.off('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write('\n');
    };
    const onData = (chunk) => {
      for (const character of chunk) {
        if (skipNextLineFeed) {
          skipNextLineFeed = false;
          if (character === '\n') {
            continue;
          }
        }
        if (character === '\u0003') {
          finish();
          reject(new Error('Owner setup cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          skipNextLineFeed = character === '\r';
          finish();
          resolve(value);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          if (value.length > 0) {
            value = Array.from(value).slice(0, -1).join('');
            if (!hidden) {
              process.stdout.write('\b \b');
            }
          }
          continue;
        }
        if (character >= ' ') {
          value += character;
          process.stdout.write(hidden ? '*' : character);
        }
      }
    };
    process.stdin.on('data', onData);
  });
}

async function main() {
  const [facilities] = await pool.execute(
    'SELECT id, name FROM facilities WHERE is_active = TRUE ORDER BY id',
  );
  if (facilities.length === 0) {
    throw new Error('No active facilities exist. Import database/parkflow.sql first.');
  }

  console.log('Active facilities:');
  for (const facility of facilities) {
    console.log(`  ${facility.id}: ${facility.name}`);
  }

  const fullName = (await prompt('Owner full name: ')).trim();
  const email = (await prompt('Owner email: ')).trim().toLowerCase();
  const phone = (await prompt('Owner phone (optional): ')).trim();
  const facilityInput = await prompt('Assigned facility IDs (comma-separated): ');
  const facilityIds = facilityInput.split(',').map((id) => Number(id.trim()));
  const password = await prompt('Owner password (input hidden): ', true);
  const passwordConfirmation = await prompt('Confirm password (input hidden): ', true);

  if (fullName.length < 2 || fullName.length > 150) {
    throw new Error('Full name must be between 2 and 150 characters.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter a valid email address.');
  }
  if (phone && !/^\+?[0-9\s()-]{7,32}$/.test(phone)) {
    throw new Error('Phone number format is invalid.');
  }
  if (!isStrongPassword(password)) {
    throw new Error('Password must be at least 12 characters with uppercase, lowercase, and numeric characters, and at most 72 UTF-8 bytes.');
  }
  if (password !== passwordConfirmation) {
    throw new Error('The passwords do not match.');
  }
  if (
    facilityIds.length === 0
    || facilityIds.some((id) => !Number.isSafeInteger(id) || id < 1)
    || new Set(facilityIds).size !== facilityIds.length
  ) {
    throw new Error('Enter distinct, positive facility IDs.');
  }

  const passwordHash = await hashPassword(password);
  const connection = await pool.getConnection();
  let lockAcquired = false;

  try {
    const [lockRows] = await connection.execute(
      'SELECT GET_LOCK(?, 10) AS acquired',
      ['parkflow_initial_owner_bootstrap'],
    );
    lockAcquired = Number(lockRows[0]?.acquired) === 1;
    if (!lockAcquired) {
      throw new Error('Could not acquire the initial-owner setup lock.');
    }

    await connection.beginTransaction();
    const [owners] = await connection.execute(
      "SELECT id FROM users WHERE role = 'OWNER' LIMIT 1 FOR UPDATE",
    );
    if (owners.length > 0) {
      throw new Error('An OWNER account already exists; use the protected registration endpoint.');
    }

    const placeholders = facilityIds.map(() => '?').join(', ');
    const [activeFacilities] = await connection.execute(
      `SELECT id
         FROM facilities
        WHERE is_active = TRUE
          AND id IN (${placeholders})
        FOR UPDATE`,
      facilityIds,
    );
    if (activeFacilities.length !== facilityIds.length) {
      throw new Error('Every selected facility must exist and be active.');
    }

    const [insertResult] = await connection.execute(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES (?, ?, ?, ?, 'OWNER')`,
      [fullName, email, phone || null, passwordHash],
    );

    for (const facilityId of facilityIds) {
      await connection.execute(
        'INSERT INTO facility_users (facility_id, user_id) VALUES (?, ?)',
        [facilityId, insertResult.insertId],
      );
    }

    await connection.commit();
    console.log(`Initial OWNER account created (user ID ${insertResult.insertId}).`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    if (lockAcquired) {
      await connection.execute('SELECT RELEASE_LOCK(?)', ['parkflow_initial_owner_bootstrap']);
    }
    connection.release();
  }
}

try {
  await main();
} catch (error) {
  console.error(`Owner setup failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
