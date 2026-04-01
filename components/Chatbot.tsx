import React, { useEffect, useRef, useState } from 'react';
import { getChatbotResponse } from '../services/geminiService';
import type { ChatMessage } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import Icon from './common/Icon';

const formatAIResponse = (responseText: string): string => {
  const trimmedResponse = responseText.trim();
  const isAlreadyList = /^\s*([*-]|\d+\.)/m.test(trimmedResponse);

  if (isAlreadyList) {
    return trimmedResponse;
  }

  let sentences: string[] = trimmedResponse.match(/[^.!?]+[.!?](\s|$)/g) || [];

  if (sentences.length <= 1 && trimmedResponse.includes(',')) {
    const clauses = trimmedResponse
      .split(',')
      .map((segment) => segment.trim())
      .filter((segment) => segment.length > 15);

    if (clauses.length > 2) {
      sentences = clauses;
    }
  }

  if (sentences.length <= 1) {
    return `• ${trimmedResponse}`;
  }

  return sentences
    .slice(0, 5)
    .map((sentence) => `• ${sentence.trim()}`)
    .join('\n');
};

const Chatbot: React.FC = () => {
  const { language } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'model',
      content:
        "Namaste! I'm KisanMitra, your AI farming assistant. How can I help you with your crops, soil, or market today?",
    },
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      inputRef.current?.focus();
    }
  }, [isLoading, isOpen, messages]);

  const handleSendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    const userMessage = inputValue.trim();

    if (!userMessage || isLoading) {
      return;
    }

    const nextHistory: ChatMessage[] = [...messages, { role: 'user', content: userMessage }];
    setMessages(nextHistory);
    setInputValue('');
    setIsLoading(true);

    try {
      const response = await getChatbotResponse(nextHistory, language);
      setMessages((previousMessages) => [...previousMessages, { role: 'model', content: formatAIResponse(response) }]);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Sorry, I couldn't connect to the AI service right now.";
      setMessages((previousMessages) => [...previousMessages, { role: 'model', content: errorMessage }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div
        className={`z-50 fixed bottom-24 right-4 sm:right-6 w-[calc(100%-2rem)] max-w-sm h-[70vh] max-h-[600px] bg-white rounded-2xl shadow-2xl flex flex-col transition-all duration-300 ease-in-out origin-bottom-right ${
          isOpen ? 'scale-100 opacity-100' : 'scale-90 opacity-0 pointer-events-none'
        }`}
        aria-hidden={!isOpen}
      >
        <div className="flex-shrink-0 flex items-center justify-between p-4 border-b bg-gray-50 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full overflow-hidden bg-white flex items-center justify-center">
              <Icon name="mascot" className="h-10 w-10" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-800">KisanMitra Assistant</h3>
              <p className="text-xs text-gray-500">Secure text chat via local AI API</p>
            </div>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="p-1 text-gray-500 rounded-full hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-green-500"
            aria-label="Close chat"
          >
            <Icon name="x-mark" className="h-6 w-6" />
          </button>
        </div>

        <div className="flex-1 p-4 overflow-y-auto bg-green-50/20">
          <div className="mb-3 text-xs text-gray-500 bg-white/80 border border-gray-200 rounded-xl p-3">
            Voice mode is temporarily disabled while AI access has been moved off the client and into a safer backend
            service.
          </div>
          <div className="space-y-4">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`flex items-start gap-3 ${message.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
              >
                <div
                  className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center overflow-hidden ${
                    message.role === 'user' ? 'bg-blue-500' : 'bg-white'
                  }`}
                >
                  <Icon
                    name={message.role === 'user' ? 'user-circle' : 'mascot'}
                    className={message.role === 'user' ? 'h-5 w-5 text-white' : 'h-8 w-8'}
                  />
                </div>
                <div
                  className={`p-3 rounded-2xl max-w-[80%] break-words whitespace-pre-wrap ${
                    message.role === 'user'
                      ? 'bg-blue-500 text-white rounded-br-none'
                      : 'bg-gray-100 text-gray-800 rounded-bl-none'
                  }`}
                >
                  {message.content}
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="flex items-start gap-3 flex-row">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-white flex items-center justify-center overflow-hidden">
                  <Icon name="mascot" className="h-8 w-8" />
                </div>
                <div className="p-3 rounded-2xl bg-gray-100 text-gray-800 rounded-bl-none">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-pulse [animation-delay:0s]"></span>
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-pulse [animation-delay:0.15s]"></span>
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-pulse [animation-delay:0.3s]"></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <form onSubmit={handleSendMessage} className="flex-shrink-0 p-4 border-t bg-white rounded-b-2xl">
          <div className="relative flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(event) => setInputValue(event.target.value)}
              placeholder="Ask a question..."
              className="w-full py-2 pl-4 pr-12 text-gray-800 bg-gray-100 border-transparent rounded-full focus:outline-none focus:ring-2 focus:ring-green-500"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !inputValue.trim()}
              className="absolute inset-y-0 right-0 flex items-center justify-center w-10 h-10 text-white bg-green-600 rounded-full transform transition-all duration-200 hover:scale-110 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:bg-gray-400 disabled:scale-100 disabled:cursor-not-allowed"
              aria-label="Send message"
            >
              <Icon name="paper-airplane" className="w-5 h-5 -ml-px" />
            </button>
          </div>
        </form>
      </div>

      <button
        onClick={() => setIsOpen(!isOpen)}
        className="z-50 fixed bottom-4 right-4 sm:right-6 w-16 h-16 bg-green-600 text-white rounded-full shadow-lg flex items-center justify-center transform transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
        aria-label={isOpen ? 'Close chat' : 'Open chat assistant'}
      >
        <div
          className="transition-transform duration-300 ease-in-out overflow-hidden rounded-full h-14 w-14 flex items-center justify-center bg-white"
          style={{ transform: isOpen ? 'rotate(90deg) scale(0.75)' : 'rotate(0) scale(1)' }}
        >
          <Icon name={isOpen ? 'x-mark' : 'mascot'} className={isOpen ? 'w-8 h-8' : 'w-14 h-14'} />
        </div>
      </button>
    </>
  );
};

export default Chatbot;
