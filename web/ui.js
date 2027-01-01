const select = s => document.querySelector(s)

async function request(path, options) {

  const response = await fetch('/api/' + path, options)

  if (!response.ok) {
    throw Error('Erreur HTTP ' + response.status)
  }

  return response.json()
}

async function refresh(action) {

  try {

    if (action) {
      await action()
    }

    const tasks = await request('tasks')

    select('ul').replaceChildren()

    for (const task of tasks) {

      const row = document.createElement('li')

      row.textContent = task.title

      const button = document.createElement('button')

      button.textContent = 'Terminer'

      button.onclick = () => {
        void refresh(() =>
          request('tasks/' + task.id, {
            method: 'DELETE'
          })
        )
      }

      row.append(button)

      select('ul').append(row)
    }

    select('p').textContent =
      tasks.length + ' tâche(s) en cours'

    const health = await request('health')

    select('small').textContent =
      'Version · ' + health.version.slice(0, 12)

  } catch (e) {

    select('p').textContent =
      e.message + ' — Actualisez la page.'
  }
}

select('form').onsubmit = async e => {

  e.preventDefault()

  await refresh(async () => {

    await request('tasks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: select('input').value
      })
    })

    select('form').reset()
  })
}

void refresh()