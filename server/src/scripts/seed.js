import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Quiz } from '../models/Quiz.js';
import mongoose from 'mongoose';

async function run() {
  await connectDB();
  const email = 'demo@arena.dev';
  let user = await User.findOne({ email });
  if (!user) {
    user = new User({ email, username: 'demo', displayName: 'Demo Host' });
    await user.setPassword('demopass123');
    await user.save();
    console.log(`✓ created user: ${email} / demopass123`);
  } else {
    console.log(`✓ user already exists: ${email}`);
  }

  await Quiz.deleteMany({
    owner: user._id,
    title: { $in: ['World Capitals', 'Mixed Trivia Showcase', 'All Question Types Demo'] },
  });

  await Quiz.create({
    owner: user._id,
    title: 'World Capitals',
    description: 'Classic multiple-choice quiz.',
    visibility: 'public', coverColor: '#6366f1', tags: ['geography', 'demo'],
    questions: [
      { type: 'mcq', prompt: 'What is the capital of Australia?', choices: [
        { text: 'Sydney', correct: false }, { text: 'Canberra', correct: true },
        { text: 'Melbourne', correct: false }, { text: 'Perth', correct: false },
      ], timeLimitSec: 15, points: 1000 },
      { type: 'mcq', prompt: 'What is the capital of Brazil?', choices: [
        { text: 'São Paulo', correct: false }, { text: 'Rio de Janeiro', correct: false },
        { text: 'Brasília', correct: true }, { text: 'Salvador', correct: false },
      ], timeLimitSec: 15, points: 1000 },
      { type: 'mcq', prompt: 'What is the capital of Egypt?', choices: [
        { text: 'Alexandria', correct: false }, { text: 'Cairo', correct: true },
        { text: 'Giza', correct: false }, { text: 'Luxor', correct: false },
      ], timeLimitSec: 12, points: 1500 },
    ],
  });
  console.log('✓ created quiz: "World Capitals"');

  await Quiz.create({
    owner: user._id,
    title: 'All Question Types Demo',
    description: 'Every supported question type: MCQ, T/F, Multi, Type, Poll, Ordering, Match, Fill-Blank, Hotspot, Classify, Draw.',
    visibility: 'public', coverColor: '#ec4899', tags: ['demo', 'showcase'],
    questions: [
      {
        type: 'mcq',
        prompt: 'Which planet is the largest in our solar system?',
        imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2b/Jupiter_and_its_shrunken_Great_Red_Spot.jpg/640px-Jupiter_and_its_shrunken_Great_Red_Spot.jpg',
        choices: [
          { text: 'Earth', correct: false }, { text: 'Jupiter', correct: true },
          { text: 'Saturn', correct: false }, { text: 'Neptune', correct: false },
        ],
        timeLimitSec: 15, points: 1000,
      },
      {
        type: 'truefalse',
        prompt: 'The Great Wall of China is visible from space with the naked eye.',
        choices: [{ text: 'True', correct: false }, { text: 'False', correct: true }],
        timeLimitSec: 10, points: 1000,
      },
      {
        type: 'multi',
        prompt: 'Which of these are programming languages? (pick all that apply)',
        choices: [
          { text: 'Python', correct: true }, { text: 'HTML', correct: false },
          { text: 'Rust', correct: true }, { text: 'JavaScript', correct: true },
          { text: 'CSS', correct: false },
        ],
        timeLimitSec: 25, points: 1500,
      },
      {
        type: 'typing',
        prompt: 'What chemical element has the symbol "Au"?',
        acceptedAnswers: ['gold', 'aurum'], caseSensitive: false,
        timeLimitSec: 20, points: 1500,
      },
      {
        type: 'poll',
        prompt: 'What\'s your favorite season? (No wrong answers!)',
        choices: [
          { text: '🌸 Spring', correct: false }, { text: '☀️ Summer', correct: false },
          { text: '🍂 Autumn', correct: false }, { text: '❄️ Winter', correct: false },
        ],
        timeLimitSec: 15, points: 500,
      },
      {
        type: 'ordering',
        prompt: 'Put these events in chronological order (Timeline).',
        items: [
          { text: 'Pyramids of Giza built', subtitle: '~2560 BC' },
          { text: 'Roman Empire founded', subtitle: '27 BC' },
          { text: 'Invention of the printing press', subtitle: '1440' },
          { text: 'Moon landing', subtitle: '1969' },
          { text: 'World Wide Web invented', subtitle: '1989' },
        ],
        timeLimitSec: 35, points: 1500,
      },
      {
        type: 'match',
        prompt: 'Match each country to its capital city.',
        pairs: [
          { left: 'France', right: 'Paris' }, { left: 'Japan', right: 'Tokyo' },
          { left: 'Egypt', right: 'Cairo' }, { left: 'Brazil', right: 'Brasília' },
        ],
        timeLimitSec: 30, points: 1500,
      },
      {
        type: 'fillblank',
        prompt: 'The capital of France is ___ and it sits on the ___ river.',
        blanks: [{ acceptedAnswers: ['Paris'] }, { acceptedAnswers: ['Seine'] }],
        caseSensitive: false, timeLimitSec: 25, points: 1500,
      },
      {
        type: 'hotspot',
        prompt: 'Click on the continent of Africa.',
        imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/83/Equirectangular_projection_SW.jpg/800px-Equirectangular_projection_SW.jpg',
        hotspots: [{ label: 'Africa', x: 47, y: 45, w: 14, h: 32 }],
        timeLimitSec: 20, points: 1500,
      },
      {
        type: 'classify',
        prompt: 'Sort each animal into the correct group.',
        categories: [{ name: 'Mammals' }, { name: 'Birds' }, { name: 'Reptiles' }],
        classifyItems: [
          { text: '🐕 Dog', categoryIdx: 0 }, { text: '🐬 Dolphin', categoryIdx: 0 },
          { text: '🦅 Eagle', categoryIdx: 1 }, { text: '🦜 Parrot', categoryIdx: 1 },
          { text: '🐍 Snake', categoryIdx: 2 }, { text: '🐊 Crocodile', categoryIdx: 2 },
        ],
        timeLimitSec: 40, points: 2000,
      },
      {
        type: 'draw',
        prompt: 'Draw a house with a tree next to it! 🏠🌳',
        timeLimitSec: 60, points: 1000,
      },
      {
        type: 'slide',
        prompt: '',
        slideContent: { text: '🎯 BONUS ROUND INCOMING!' },
        timeLimitSec: 5, points: 0,
      },
      {
        type: 'mcq',
        prompt: 'What is the smallest prime number?',
        multiplier: 2,
        roundType: 'double',
        choices: [
          { text: '0', correct: false }, { text: '1', correct: false },
          { text: '2', correct: true }, { text: '3', correct: false },
        ],
        timeLimitSec: 20, points: 1000,
      },
      {
        type: 'typing',
        prompt: 'What is the chemical formula for water? (Double Points!)',
        multiplier: 2,
        acceptedAnswers: ['H2O', 'h2o'], caseSensitive: false,
        timeLimitSec: 15, points: 1500,
      },
      {
        type: 'slide',
        prompt: '',
        slideContent: { text: '⭐ FINAL BOSS ROUND!' },
        timeLimitSec: 3, points: 0,
      },
      {
        type: 'multi',
        prompt: 'Which of these are types of clouds? (Pick all correct - Triple Points!)',
        multiplier: 3,
        roundType: 'triple',
        choices: [
          { text: 'Stratus', correct: true }, { text: 'Cumulus', correct: true },
          { text: 'Pancake', correct: false }, { text: 'Cirrus', correct: true },
          { text: 'Granite', correct: false },
        ],
        timeLimitSec: 30, points: 1000,
      },
      {
        type: 'slide',
        prompt: '',
        slideContent: { text: '🎲 MYSTERY ROUND - Multiplier is hidden!' },
        timeLimitSec: 4, points: 0,
      },
      {
        type: 'mcq',
        prompt: 'What is the largest ocean on Earth?',
        multiplier: 2,
        roundType: 'mystery',
        choices: [
          { text: 'Atlantic Ocean', correct: false }, { text: 'Indian Ocean', correct: false },
          { text: 'Arctic Ocean', correct: false }, { text: 'Pacific Ocean', correct: true },
        ],
        timeLimitSec: 15, points: 1000,
      },
    ],
  });
  console.log('✓ created quiz: "All Question Types Demo" (11 types + slides + multipliers)');

  await mongoose.disconnect();
  console.log('\n→ Log in at http://localhost:6060/login');
  console.log('  email: demo@arena.dev   password: demopass123\n');
}

run().catch((err) => { console.error(err); process.exit(1); });
