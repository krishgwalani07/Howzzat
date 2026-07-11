const SHEET_NAME = 'Registrations'

function doGet() {
  try {
    const sheet = getSheet_()
    const values = sheet.getDataRange().getDisplayValues()

    if (values.length < 2) return json_({ success: true, teams: [] })

    const [headers, ...rows] = values
    const teams = rows
      .filter((row) => row[0])
      .map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] || ''])))

    return json_({ success: true, teams })
  } catch (error) {
    return json_({ success: false, message: error.message })
  }
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents)
    const requiredFields = ['teamName', 'department', 'captainName', 'contactNumber', 'emailAddress', 'roster']
    requiredFields.forEach((field) => {
      if (!data[field] || (Array.isArray(data[field]) && data[field].length === 0)) {
        throw new Error(`Missing required field: ${field}`)
      }
    })

    const roster = Array.isArray(data.roster) ? data.roster.join('\n') : String(data.roster)
    getSheet_().appendRow([
      data.teamName,
      data.department,
      data.captainName,
      data.contactNumber,
      data.emailAddress,
      roster,
      new Date(),
    ])

    return json_({ success: true, message: 'Team registered successfully.' })
  } catch (error) {
    return json_({ success: false, message: error.message })
  }
}

function getSheet_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME)
  if (!sheet) throw new Error(`Create a sheet tab named "${SHEET_NAME}" first.`)
  return sheet
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON)
}
