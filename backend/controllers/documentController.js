const DocumentChunk = require('../models/DocumentChunk');
const { indexDocument } = require('../services/ragService');

async function listDocuments(req, res, next) {
  try {
    const grouped = await DocumentChunk.aggregate([
      { $match: { userId: req.user._id } },
      {
        $group: {
          _id: '$documentId',
          fileName: { $first: '$fileName' },
          chunkCount: { $sum: 1 },
          createdAt: { $min: '$createdAt' },
        },
      },
      { $sort: { createdAt: -1 } },
    ]);

    const documents = grouped.map((item) => ({
      documentId: item._id,
      fileName: item.fileName,
      chunkCount: item.chunkCount,
      createdAt: item.createdAt,
    }));

    return res.json({ documents });
  } catch (err) {
    return next(err);
  }
}

async function uploadDocument(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please select a .pdf, .txt, or .md file.' });
    }

    const result = await indexDocument({
      userId: req.user._id,
      file: req.file,
    });

    return res.status(201).json({ document: result });
  } catch (err) {
    return next(err);
  }
}

async function deleteDocument(req, res, next) {
  try {
    const result = await DocumentChunk.deleteMany({
      userId: req.user._id,
      documentId: req.params.documentId,
    });

    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Document not found.' });
    }

    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listDocuments,
  uploadDocument,
  deleteDocument,
};
