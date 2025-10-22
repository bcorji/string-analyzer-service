const express = require(‘express’);
const crypto = require(‘crypto’);

const app = express();
app.use(express.json());

// In-memory storage (use a database for production)
const stringStore = new Map();

// Helper function to compute string properties
function analyzeString(value) {
const length = value.length;

// Check palindrome (case-insensitive)
const normalized = value.toLowerCase().replace(/\s/g, ‘’);
const is_palindrome = normalized === normalized.split(’’).reverse().join(’’);

// Unique characters
const unique_characters = new Set(value).size;

// Word count
const word_count = value.trim().split(/\s+/).filter(w => w.length > 0).length;

// SHA-256 hash
const sha256_hash = crypto.createHash(‘sha256’).update(value).digest(‘hex’);

// Character frequency map
const character_frequency_map = {};
for (const char of value) {
character_frequency_map[char] = (character_frequency_map[char] || 0) + 1;
}

return {
value,
length,
is_palindrome,
unique_characters,
word_count,
sha256_hash,
character_frequency_map
};
}

// 1. Create/Analyze String - POST /strings
app.post(’/strings’, (req, res) => {
// Validate request body
if (!req.body || typeof req.body !== ‘object’) {
return res.status(400).json({ error: ‘Invalid request body’ });
}

if (!(‘value’ in req.body)) {
return res.status(400).json({ error: ‘Missing “value” field’ });
}

if (typeof req.body.value !== ‘string’) {
return res.status(422).json({ error: ‘Invalid data type for “value” (must be a string)’ });
}

const { value } = req.body;
const analyzed = analyzeString(value);

// Check if string already exists
if (stringStore.has(analyzed.sha256_hash)) {
return res.status(409).json({ error: ‘String already exists in the system’ });
}

// Store the analyzed string
stringStore.set(analyzed.sha256_hash, analyzed);

res.status(201).json(analyzed);
});

// 2. Get Specific String - GET /strings/:identifier
app.get(’/strings/:identifier’, (req, res) => {
const { identifier } = req.params;

// Try to find by hash first
let stringData = stringStore.get(identifier);

// If not found, try to find by computing hash of the identifier (in case it’s the actual string)
if (!stringData) {
const hash = crypto.createHash(‘sha256’).update(identifier).digest(‘hex’);
stringData = stringStore.get(hash);
}

if (!stringData) {
return res.status(404).json({ error: ‘String does not exist in the system’ });
}

res.status(200).json(stringData);
});

// 3. Get All Strings with Filtering - GET /strings
app.get(’/strings’, (req, res) => {
const { is_palindrome, min_length, max_length, word_count, contains_character } = req.query;

// Validate query parameters
if (is_palindrome !== undefined && is_palindrome !== ‘true’ && is_palindrome !== ‘false’) {
return res.status(400).json({ error: ‘Invalid value for is_palindrome (must be true or false)’ });
}

if (min_length !== undefined && (isNaN(min_length) || parseInt(min_length) < 0)) {
return res.status(400).json({ error: ‘Invalid value for min_length (must be a non-negative integer)’ });
}

if (max_length !== undefined && (isNaN(max_length) || parseInt(max_length) < 0)) {
return res.status(400).json({ error: ‘Invalid value for max_length (must be a non-negative integer)’ });
}

if (word_count !== undefined && (isNaN(word_count) || parseInt(word_count) < 0)) {
return res.status(400).json({ error: ‘Invalid value for word_count (must be a non-negative integer)’ });
}

if (contains_character !== undefined && (typeof contains_character !== ‘string’ || contains_character.length !== 1)) {
return res.status(400).json({ error: ‘Invalid value for contains_character (must be a single character)’ });
}

// Filter strings
let results = Array.from(stringStore.values());

if (is_palindrome !== undefined) {
const isPalindromeFilter = is_palindrome === ‘true’;
results = results.filter(s => s.is_palindrome === isPalindromeFilter);
}

if (min_length !== undefined) {
results = results.filter(s => s.length >= parseInt(min_length));
}

if (max_length !== undefined) {
results = results.filter(s => s.length <= parseInt(max_length));
}

if (word_count !== undefined) {
results = results.filter(s => s.word_count === parseInt(word_count));
}

if (contains_character !== undefined) {
results = results.filter(s => s.value.includes(contains_character));
}

res.status(200).json({
count: results.length,
results
});
});

// 4. Natural Language Filtering - GET /strings/filter-by-natural-language
app.get(’/strings/filter-by-natural-language’, (req, res) => {
const { query } = req.query;

if (!query) {
return res.status(400).json({ error: ‘Missing query parameter’ });
}

const filters = {};
const queryLower = query.toLowerCase();

try {
// Parse natural language query
if (queryLower.includes(‘palindrome’) || queryLower.includes(‘palindromic’)) {
filters.is_palindrome = ‘true’;
}

```
if (queryLower.includes('single word')) {
  filters.word_count = '1';
}

// Match "longer than X characters"
const longerThanMatch = queryLower.match(/longer than (\d+)/);
if (longerThanMatch) {
  filters.min_length = String(parseInt(longerThanMatch[1]) + 1);
}

// Match "shorter than X characters"
const shorterThanMatch = queryLower.match(/shorter than (\d+)/);
if (shorterThanMatch) {
  filters.max_length = String(parseInt(shorterThanMatch[1]) - 1);
}

// Match "containing/contains the letter X" or "containing/contains X"
const containsMatch = queryLower.match(/contains? (?:the letter |the )?([a-z])/);
if (containsMatch) {
  filters.contains_character = containsMatch[1];
}

// Match "first vowel" (a)
if (queryLower.includes('first vowel')) {
  filters.contains_character = 'a';
}

// Check if we parsed anything
if (Object.keys(filters).length === 0) {
  return res.status(400).json({ error: 'Unable to parse natural language query' });
}

// Check for conflicting filters
if (filters.min_length && filters.max_length && parseInt(filters.min_length) > parseInt(filters.max_length)) {
  return res.status(422).json({ error: 'Query parsed but resulted in conflicting filters' });
}

// Apply filters
let results = Array.from(stringStore.values());

if (filters.is_palindrome !== undefined) {
  const isPalindromeFilter = filters.is_palindrome === 'true';
  results = results.filter(s => s.is_palindrome === isPalindromeFilter);
}

if (filters.min_length !== undefined) {
  results = results.filter(s => s.length >= parseInt(filters.min_length));
}

if (filters.max_length !== undefined) {
  results = results.filter(s => s.length <= parseInt(filters.max_length));
}

if (filters.word_count !== undefined) {
  results = results.filter(s => s.word_count === parseInt(filters.word_count));
}

if (filters.contains_character !== undefined) {
  results = results.filter(s => s.value.includes(filters.contains_character));
}

res.status(200).json({
  interpreted_query: {
    original: query,
    parsed_filters: filters
  },
  count: results.length,
  results
});
```

} catch (error) {
res.status(400).json({ error: ‘Unable to parse natural language query’ });
}
});

// 5. Delete String - DELETE /strings/:identifier
app.delete(’/strings/:identifier’, (req, res) => {
const { identifier } = req.params;

// Try to delete by hash first
let deleted = stringStore.delete(identifier);

// If not found, try to find by computing hash of the identifier
if (!deleted) {
const hash = crypto.createHash(‘sha256’).update(identifier).digest(‘hex’);
deleted = stringStore.delete(hash);
}

if (!deleted) {
return res.status(404).json({ error: ‘String does not exist in the system’ });
}

res.status(204).send();
});

// Error handling middleware
app.use((err, req, res, next) => {
console.error(err.stack);
res.status(500).json({ error: ‘Internal server error’ });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
console.log(`String Analyzer Service running on port ${PORT}`);
});

module.exports = app;
