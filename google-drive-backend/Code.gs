/**
 * NLS Companion App — Google Drive (5 TB) Free Cloud Backend
 * ==========================================================
 * 1. Go to https://script.google.com/ -> "New project".
 * 2. Delete default code, paste this ENTIRE file, click Save.
 * 3. Click Deploy -> New deployment -> Select type: Web app.
 *    - Execute as: Me (your 5 TB Google account)
 *    - Who has access: Anyone
 * 4. Click Deploy -> Authorize -> Copy the Web App URL (ends with /exec).
 * 5. Paste that URL into the NLS App -> "Google Drive Setup" (or Trainer -> Sync).
 *
 * All data, photos, PDFs, voice notes, and attendance images are saved
 * ONLY inside YOUR Google Drive folder: "NLS_App_Data".
 */

var ROOT_FOLDER_NAME = 'NLS_App_Data';
var DB_FILE_NAME = 'nls_database.json';
var SUBFOLDERS = ['chat_photos', 'chat_pdfs', 'chat_voice', 'attendance_photos', 'submissions'];

function getOrCreateFolder(parent, name) {
  var it = parent ? parent.getFoldersByName(name) : DriveApp.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent ? parent.createFolder(name) : DriveApp.createFolder(name);
}

function getRootFolder() {
  return getOrCreateFolder(null, ROOT_FOLDER_NAME);
}

function getDefaultDb() {
  return {
    batches: [],
    users: [],
    assignments: [],
    submissions: [],
    attendance: [],
    skills: [],
    messages: [],
    dailyFeedback: [],
    notices: [],
    syllabusProgress: [],
    timetable: [],
    paperPattern: [],
    duolingoLogs: [],
    updatedAt: new Date().toISOString(),
  };
}

function readDbFile() {
  var root = getRootFolder();
  var it = root.getFilesByName(DB_FILE_NAME);
  if (!it.hasNext()) {
    var fresh = getDefaultDb();
    root.createFile(DB_FILE_NAME, JSON.stringify(fresh), MimeType.PLAIN_TEXT);
    return fresh;
  }
  try {
    return JSON.parse(it.next().getBlob().getDataAsString());
  } catch (e) {
    return getDefaultDb();
  }
}

function writeDbFile(data) {
  data.updatedAt = new Date().toISOString();
  var root = getRootFolder();
  var it = root.getFilesByName(DB_FILE_NAME);
  var json = JSON.stringify(data);
  if (it.hasNext()) {
    it.next().setContent(json);
  } else {
    root.createFile(DB_FILE_NAME, json, MimeType.PLAIN_TEXT);
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function upsertItem(list, item) {
  if (!Array.isArray(list)) list = [];
  var id = item.id || (item.studentId && item.subModuleId ? item.studentId + '_' + item.subModuleId : null);
  if (!id) {
    list.push(item);
    return list;
  }
  var idx = -1;
  for (var i = 0; i < list.length; i++) {
    var cur = list[i];
    var curId = cur.id || (cur.studentId && cur.subModuleId ? cur.studentId + '_' + cur.subModuleId : null);
    if (curId === id) {
      idx = i;
      break;
    }
  }
  if (idx >= 0) {
    list[idx] = Object.assign({}, list[idx], item);
  } else {
    list.push(item);
  }
  return list;
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'pull';
  if (action === 'ping') {
    var root = getRootFolder();
    return jsonOut({
      ok: true,
      storage: 'Google Drive',
      folderName: root.getName(),
      folderUrl: root.getUrl(),
    });
  }

  var lock = LockService.getScriptLock();
  lock.tryLock(5000);
  try {
    var db = readDbFile();
    if (action === 'messages') {
      var since = (e && e.parameter && e.parameter.since) ? e.parameter.since : '';
      var msgs = db.messages || [];
      if (since) {
        msgs = msgs.filter(function (m) { return m.timestamp > since; });
      }
      return jsonOut({ ok: true, messages: msgs, updatedAt: db.updatedAt });
    }
    return jsonOut({ ok: true, db: db, updatedAt: db.updatedAt });
  } finally {
    lock.releaseLock();
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    var action = body.action || '';

    // 1. Upload ANY file (Photo / PDF / Doc / Voice Note / Attendance Photo) straight to Google Drive
    if (action === 'upload') {
      var root = getRootFolder();
      var folderName = SUBFOLDERS.indexOf(body.folder) >= 0 ? body.folder : 'chat_pdfs';
      var folder = getOrCreateFolder(root, folderName);
      var base64 = body.base64 || '';
      if (base64.indexOf(',') >= 0) base64 = base64.split(',')[1];
      var bytes = Utilities.base64Decode(base64);
      var mimeType = body.mimeType || 'application/octet-stream';
      var fileName = body.fileName || ('file_' + Date.now());
      var file = folder.createFile(Utilities.newBlob(bytes, mimeType, fileName));
      // Allow students with the link inside the app to view/download smoothly
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      var fileId = file.getId();
      var isImage = mimeType.indexOf('image/') === 0;
      var directUrl = isImage
        ? 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200'
        : 'https://drive.google.com/uc?export=download&id=' + fileId;
      return jsonOut({
        ok: true,
        fileId: fileId,
        url: directUrl,
        viewUrl: file.getUrl(),
        fileName: fileName,
      });
    }

    var db = readDbFile();

    // 2. Upsert a single item in any collection (fast!)
    if (action === 'upsert') {
      var col = body.collection;
      var item = body.item;
      if (!col || !item) return jsonOut({ ok: false, error: 'Missing collection or item' });
      db[col] = upsertItem(db[col] || [], item);
      writeDbFile(db);
      return jsonOut({ ok: true, collection: col, updatedAt: db.updatedAt });
    }

    // 3. Batch upsert multiple items (for initial push or AI Attendance Scan)
    if (action === 'batch_upsert') {
      var itemsMap = body.collections || {};
      Object.keys(itemsMap).forEach(function (k) {
        var arr = itemsMap[k];
        if (!Array.isArray(arr)) return;
        for (var i = 0; i < arr.length; i++) {
          db[k] = upsertItem(db[k] || [], arr[i]);
        }
      });
      writeDbFile(db);
      return jsonOut({ ok: true, updatedAt: db.updatedAt });
    }

    // 4. Delete an item by id
    if (action === 'delete') {
      var delCol = body.collection;
      var delId = body.id;
      if (Array.isArray(db[delCol])) {
        db[delCol] = db[delCol].filter(function (x) { return x.id !== delId; });
        writeDbFile(db);
      }
      return jsonOut({ ok: true, updatedAt: db.updatedAt });
    }

    return jsonOut({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
