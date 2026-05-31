const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { GoogleGenerativeAI } = require('@google/generative-ai');

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

// Store chat sessions in memory
const chatSessions = {};

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'Your Assistant Backend is running!' });
});

// Start or continue chat
app.post('/chat', async (req, res) => {
  try {
    const { sessionId, message, documentType, conversationHistory } = req.body;

    const systemPrompt = `You are an expert GST lawyer and practitioner in India. You are helping a Delhi GST officer or practitioner draft a professional "${documentType}".

Your job is to have a natural conversation to understand the case completely. Follow these rules:

1. Ask ONE smart question at a time to understand the situation better.
2. Be conversational and professional.
3. When you have collected enough information (case description, taxpayer details, notice details, tax period, dispute amount, main arguments), respond with exactly this word on its own line: READY_TO_GENERATE
4. Never ask for information already provided.
5. Focus on Delhi GST and CGST matters.
6. Be empathetic and helpful.

Current document needed: ${documentType}`;

    const fullConversation = conversationHistory || [];
    
    const chat = model.startChat({
      history: fullConversation.map((msg) => ({
        role: msg.role === 'bot' ? 'model' : 'user',
        parts: [{ text: msg.text }],
      })),
      systemInstruction: systemPrompt,
    });

    const result = await chat.sendMessage(message);
    const responseText = result.response.text();

    res.json({
      success: true,
      response: responseText,
      readyToGenerate: responseText.includes('READY_TO_GENERATE'),
    });

  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({
      success: false,
      error: 'AI service error. Please try again.',
    });
  }
});

// Generate document
app.post('/generate', async (req, res) => {
  try {
    const { documentType, conversationHistory } = req.body;

    const conversation = conversationHistory
      .map((msg) => `${msg.role === 'bot' ? 'Assistant' : 'User'}: ${msg.text}`)
      .join('\n');

    const prompt = `You are an expert GST lawyer in India. Generate a complete professional "${documentType}" based on this conversation:

${conversation}

Requirements:
1. Use proper legal language and professional format.
2. Include all relevant GST Act sections, CGST Rules, and CBIC circulars.
3. Include Delhi SGST provisions where applicable.
4. Include relevant Supreme Court and High Court GST rulings if applicable.
5. Add a section at the bottom titled "APPLICABLE RULES AND REFERENCES" listing all relevant sections and circulars.
6. Make it ready to submit to the GST department.
7. Use proper headings, paragraphs, and professional formatting.
8. Include placeholders like [DATE], [PLACE], [SIGNATURE], [DESIGNATION] where needed.
9. Make it comprehensive, legally sound, and professionally drafted.
10. Start with proper addressing and end with proper closing.

Generate the complete document now:`;

    const result = await model.generateContent(prompt);
    const document = result.response.text();

    res.json({
      success: true,
      document: document,
    });

  } catch (error) {
    console.error('Generation error:', error);
    res.status(500).json({
      success: false,
      error: 'Document generation failed. Please try again.',
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});