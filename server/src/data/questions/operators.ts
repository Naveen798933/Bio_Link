import { makeQuestion, type QuestionSeedInput } from './helpers.js';

const questions: QuestionSeedInput[] = [
  {"id": "pm-foundation-v1-10-case1", "dayNumber": 10, "conceptId": "lesson-10-case1", "questionText": "Which check accepts exactly 18 and all higher ages?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "age > 18"}, {"id": "b", "text": "age == 18"}, {"id": "c", "text": "age >= 18"}, {"id": "d", "text": "age < 18"}], "correctOptionIds": ["c"], "explanationEnglish": "The rule includes 18. Test 17, 18 and 19 to confirm False, True and True.", "explanationTenglish": "18 kuda accept avvali. > maatrame vaadithe 18 miss avuthundi.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-case2", "dayNumber": 10, "conceptId": "lesson-10-case2", "questionText": "What does 1 <= 3 < 5 return?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "False"}, {"id": "b", "text": "True"}, {"id": "c", "text": "3"}, {"id": "d", "text": "SyntaxError"}], "correctOptionIds": ["b"], "explanationEnglish": "Both comparisons pass. A chain checks adjacent values and evaluates the middle expression only once.", "explanationTenglish": "1 kanna 3 ekkuva. 3 anedi 5 kanna thakkuva. Rendu checks pass ayyayi.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-case3", "dayNumber": 10, "conceptId": "lesson-10-case3", "questionText": "How does Python handle \"7\" > 3?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "TypeError"}, {"id": "b", "text": "True"}, {"id": "c", "text": "False"}, {"id": "d", "text": "7"}], "correctOptionIds": ["a"], "explanationEnglish": "Ordering a string and an integer directly is unsupported. Use int(\"7\") > 3 for numeric order.", "explanationTenglish": "Text ni integer tho direct ga order cheyyalem. Mundu int tho maarchithe 7 > 3 True.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-01", "dayNumber": 10, "conceptId": "foundation-10-1", "questionText": "Which operator tests equality?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "="}, {"id": "b", "text": "!="}, {"id": "c", "text": "=="}, {"id": "d", "text": ">="}], "correctOptionIds": ["c"], "explanationEnglish": "Two equal signs ask whether the values match.", "explanationTenglish": "Rendu equal signs values okate naa ani check chesthayi.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-02", "dayNumber": 10, "conceptId": "foundation-10-2", "questionText": "What does 5 != 5 return?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "True"}, {"id": "b", "text": "False"}, {"id": "c", "text": "5"}, {"id": "d", "text": "None"}], "correctOptionIds": ["b"], "explanationEnglish": "Both numbers are equal.", "explanationTenglish": "Rendu okate kabatti different ani cheppalem.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-03", "dayNumber": 10, "conceptId": "foundation-10-3", "questionText": "Which test means fewer than 10 items?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "count < 10"}, {"id": "b", "text": "count <= 10"}, {"id": "c", "text": "count > 10"}, {"id": "d", "text": "count == 10"}], "correctOptionIds": ["a"], "explanationEnglish": "Exactly 10 must fail.", "explanationTenglish": "10 ni include cheyyakudadhu.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-04", "dayNumber": 10, "conceptId": "foundation-10-4", "questionText": "What is 8 >= 8?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "False"}, {"id": "b", "text": "8"}, {"id": "c", "text": "Error"}, {"id": "d", "text": "True"}], "correctOptionIds": ["d"], "explanationEnglish": "Equality is allowed here.", "explanationTenglish": "Equal ayina accept chesthundi.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-05", "dayNumber": 10, "conceptId": "foundation-10-5", "questionText": "Which is a Boolean result?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "\"True\""}, {"id": "b", "text": "1"}, {"id": "c", "text": "True"}, {"id": "d", "text": "\"1\""}], "correctOptionIds": ["c"], "explanationEnglish": "The unquoted word is a bool.", "explanationTenglish": "Quotes lo True raasthe adi text.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-06", "dayNumber": 10, "conceptId": "foundation-10-6", "questionText": "What is 7 == 7.0?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "False"}, {"id": "b", "text": "True"}, {"id": "c", "text": "TypeError"}, {"id": "d", "text": "7"}], "correctOptionIds": ["b"], "explanationEnglish": "The numbers have equal values.", "explanationTenglish": "Types veraina numeric values okate.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-07", "dayNumber": 10, "conceptId": "foundation-10-7", "questionText": "What is \"8\" == 8?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "False"}, {"id": "b", "text": "True"}, {"id": "c", "text": "TypeError"}, {"id": "d", "text": "8"}], "correctOptionIds": ["a"], "explanationEnglish": "Text and an integer are different.", "explanationTenglish": "Okati text, inkoti number.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-08", "dayNumber": 10, "conceptId": "foundation-10-8", "questionText": "What does \"10\" < \"2\" give?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "False"}, {"id": "b", "text": "10"}, {"id": "c", "text": "TypeError"}, {"id": "d", "text": "True"}], "correctOptionIds": ["d"], "explanationEnglish": "The first characters decide the order.", "explanationTenglish": "Modati character 1 anedi 2 kanna mundu vasthundi.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-09", "dayNumber": 10, "conceptId": "foundation-10-9", "questionText": "Which expression includes both endpoints?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "1 < x < 5"}, {"id": "b", "text": "1 < x <= 5"}, {"id": "c", "text": "1 <= x <= 5"}, {"id": "d", "text": "1 <= x < 5"}], "correctOptionIds": ["c"], "explanationEnglish": "Both signs allow equality.", "explanationTenglish": "Rendu vaipula equal undaali.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-10", "dayNumber": 10, "conceptId": "foundation-10-10", "questionText": "After x = 4, what does print(x > 4) show?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "True"}, {"id": "b", "text": "False"}, {"id": "c", "text": "4"}, {"id": "d", "text": "None"}], "correctOptionIds": ["b"], "explanationEnglish": "Four is equal to the boundary.", "explanationTenglish": "4 anedi 4 kanna ekkuva kaadu.", "maxMarks": 1},
  {"id": "pm-foundation-v1-10-11", "dayNumber": 10, "conceptId": "foundation-10-11", "questionText": "Read one integer score. Print True if the score is at least 40, otherwise print False. No prompts.", "questionType": "write_program", "difficulty": "beginner", "referenceSolution": "score = int(input())\nprint(score >= 40)", "exampleCode": "score = int(input())\nprint(score >= 40)", "sampleTestCases": [{"id": "t0", "stdin": "40", "expectedOutput": "True", "isHidden": false, "marksWeight": 1}], "hiddenTestCases": [{"id": "t1", "stdin": "39", "expectedOutput": "False", "isHidden": true, "marksWeight": 1}, {"id": "t2", "stdin": "41", "expectedOutput": "True", "isHidden": true, "marksWeight": 1}, {"id": "t3", "stdin": "0", "expectedOutput": "False", "isHidden": true, "marksWeight": 1}, {"id": "t4", "stdin": "100", "expectedOutput": "True", "isHidden": true, "marksWeight": 1}], "maxMarks": 1, "estimatedSeconds": 150, "explanationEnglish": "The first line reads a whole number. The second compares it with 40 and prints the Boolean directly. For 40 the equality part makes the answer True. No if statement is required.", "explanationTenglish": "Mundu input ni int ga maarchandi. Score 39 ayithe False, 40 ayithe True, 41 ayina True. Boundary ni kuda accept cheyyali kabatti >= sari."},
  {"id": "pm-foundation-v1-11-case1", "dayNumber": 11, "conceptId": "lesson-11-case1", "questionText": "What happens in False and (5 / 0 > 1)?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "ZeroDivisionError"}, {"id": "b", "text": "It returns True"}, {"id": "c", "text": "It returns 5"}, {"id": "d", "text": "It returns False"}], "correctOptionIds": ["d"], "explanationEnglish": "The left side already decides the result. Python skips the division entirely.", "explanationTenglish": "Left side False kabatti and akkade aagipothundi. Division run avvadu.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-case2", "dayNumber": 11, "conceptId": "lesson-11-case2", "questionText": "What does 0 or 7 return?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "True"}, {"id": "b", "text": "False"}, {"id": "c", "text": "7"}, {"id": "d", "text": "0"}], "correctOptionIds": ["c"], "explanationEnglish": "Zero is falsy. The or operator returns the second operand itself. Logical and and or can return values other than Booleans.", "explanationTenglish": "0 falsy kabatti or next value 7 ni isthundi. Result ikkada number, Boolean kaadu.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-case3", "dayNumber": 11, "conceptId": "lesson-11-case3", "questionText": "How is True or False and False grouped?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "(True or False) and False"}, {"id": "b", "text": "True or (False and False)"}, {"id": "c", "text": "Only left to right"}, {"id": "d", "text": "It is invalid"}], "correctOptionIds": ["b"], "explanationEnglish": "The operator and binds more tightly than or. The first True then short-circuits the whole right side.", "explanationTenglish": "and ki or kanna priority ekkuva. Mundu unna True valle or result fix avuthundi.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-01", "dayNumber": 11, "conceptId": "foundation-11-1", "questionText": "Which operator requires both flags to be True?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "or"}, {"id": "b", "text": "not"}, {"id": "c", "text": "!="}, {"id": "d", "text": "and"}], "correctOptionIds": ["d"], "explanationEnglish": "One False flag is enough to fail.", "explanationTenglish": "Rendu True ayithene and True.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-02", "dayNumber": 11, "conceptId": "foundation-11-2", "questionText": "Which operator allows either flag to pass?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "and"}, {"id": "b", "text": "not"}, {"id": "c", "text": "or"}, {"id": "d", "text": "=="}], "correctOptionIds": ["c"], "explanationEnglish": "One True flag is enough.", "explanationTenglish": "Okkati True ayina chaalu.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-03", "dayNumber": 11, "conceptId": "foundation-11-3", "questionText": "What is not False?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "False"}, {"id": "b", "text": "True"}, {"id": "c", "text": "None"}, {"id": "d", "text": "0"}], "correctOptionIds": ["b"], "explanationEnglish": "not reverses the truth value.", "explanationTenglish": "False ni reverse chesthe True.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-04", "dayNumber": 11, "conceptId": "foundation-11-4", "questionText": "What is True or True?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "True"}, {"id": "b", "text": "False"}, {"id": "c", "text": "None"}, {"id": "d", "text": "2"}], "correctOptionIds": ["a"], "explanationEnglish": "Both are allowed to pass together.", "explanationTenglish": "Rendu True ayina or True.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-05", "dayNumber": 11, "conceptId": "foundation-11-5", "questionText": "What is False or False?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "True"}, {"id": "b", "text": "None"}, {"id": "c", "text": "Error"}, {"id": "d", "text": "False"}], "correctOptionIds": ["d"], "explanationEnglish": "Neither side is true.", "explanationTenglish": "Okkati kuda True ledu.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-06", "dayNumber": 11, "conceptId": "foundation-11-6", "questionText": "What is 4 > 1 and 2 > 3?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "True"}, {"id": "b", "text": "2"}, {"id": "c", "text": "False"}, {"id": "d", "text": "4"}], "correctOptionIds": ["c"], "explanationEnglish": "The second comparison fails.", "explanationTenglish": "Rendo check False kabatti result False.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-07", "dayNumber": 11, "conceptId": "foundation-11-7", "questionText": "What is not (True or False)?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "True"}, {"id": "b", "text": "False"}, {"id": "c", "text": "None"}, {"id": "d", "text": "Error"}], "correctOptionIds": ["b"], "explanationEnglish": "Reverse the result inside the brackets.", "explanationTenglish": "Lopala True. not valla False.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-08", "dayNumber": 11, "conceptId": "foundation-11-8", "questionText": "Which has highest priority among these?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "not"}, {"id": "b", "text": "and"}, {"id": "c", "text": "or"}, {"id": "d", "text": "All equal"}], "correctOptionIds": ["a"], "explanationEnglish": "not binds before and and or.", "explanationTenglish": "Ee moodintilo not ki first priority.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-09", "dayNumber": 11, "conceptId": "foundation-11-9", "questionText": "What does 0 and 9 return?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "9"}, {"id": "b", "text": "True"}, {"id": "c", "text": "None"}, {"id": "d", "text": "0"}], "correctOptionIds": ["d"], "explanationEnglish": "The first falsy operand is returned.", "explanationTenglish": "0 falsy kabatti akkade aaguthundi.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-10", "dayNumber": 11, "conceptId": "foundation-11-10", "questionText": "What is not \"False\"?", "questionType": "single_mcq", "difficulty": "beginner", "options": [{"id": "a", "text": "True"}, {"id": "b", "text": "\"True\""}, {"id": "c", "text": "False"}, {"id": "d", "text": "None"}], "correctOptionIds": ["c"], "explanationEnglish": "A nonempty string is truthy.", "explanationTenglish": "Text khaali ledu kabatti not result False.", "maxMarks": 1},
  {"id": "pm-foundation-v1-11-11", "dayNumber": 11, "conceptId": "foundation-11-11", "questionText": "Read two integers on separate lines, marks then attendance percentage. Print True only if marks are at least 40 and attendance is at least 75. Otherwise print False. No prompts.", "questionType": "write_program", "difficulty": "beginner", "referenceSolution": "marks = int(input())\nattendance = int(input())\nprint(marks >= 40 and attendance >= 75)", "exampleCode": "marks = int(input())\nattendance = int(input())\nprint(marks >= 40 and attendance >= 75)", "sampleTestCases": [{"id": "t0", "stdin": "40\n75", "expectedOutput": "True", "isHidden": false, "marksWeight": 1}], "hiddenTestCases": [{"id": "t1", "stdin": "39\n80", "expectedOutput": "False", "isHidden": true, "marksWeight": 1}, {"id": "t2", "stdin": "90\n74", "expectedOutput": "False", "isHidden": true, "marksWeight": 1}, {"id": "t3", "stdin": "41\n76", "expectedOutput": "True", "isHidden": true, "marksWeight": 1}, {"id": "t4", "stdin": "0\n0", "expectedOutput": "False", "isHidden": true, "marksWeight": 1}], "maxMarks": 1, "estimatedSeconds": 150, "explanationEnglish": "Read marks first and attendance second. The sample meets both requirements exactly. One failed check makes the result False, even if the other number is very high.", "explanationTenglish": "Marks 40, attendance 75 unte rendu checks True. Attendance 74 ki taggithe marks saripoyina and valla final answer False. Inputs separate lines lo ivvandi."},
];
export const operatorQuestions = questions.map(makeQuestion);

export const operatorNotes = [
  {
    "topic_id": "day-10",
    "description": "Compare values and build conditional logic using ==, !=, >, <, >=, and <=.",
    "summary": "In score = 40, the single equal sign assigns a number to a name. In score == 40, the two equal signs compare values. A comparison of ordinary numbers returns a Boolean, either True or False.",
    "key_takeaways": [
      "Use = to assign and == to compare.",
      "Use >= or <= when equality is allowed.",
      "Convert input to numbers before comparing scores."
    ],
    "code_snippet": {
      "title": "A score of 40 is enough to pass. Does 40 > 40 work?",
      "code": "score = 40\nprint(score > 40)\nprint(score >= 40)\nprint(score == 40)",
      "output": "False\nTrue\nTrue"
    },
    "pdf_url": "/notes/PythonMama_Day10.pdf",
    "lesson_explanation": "In score = 40, the single equal sign assigns a number to a name. In score == 40, the two equal signs compare values. A comparison of ordinary numbers returns a Boolean, either True or False.\n\nUse == for equal and != for different. Use < for less than and > for greater than. Add = to include the boundary. At least 40 means >= 40. At most 40 means <= 40. Write the symbols together in this order.\n\ninput() returns text. The string \"10\" is different from the integer 10. Comparing two strings uses character order, so \"10\" < \"2\" is True because \"1\" comes before \"2\". Convert both to integers for a numeric comparison.",
    "youtube_short_url": "https://youtube.com/shorts/AX6GWgiLfww?si=UNI4xlMFl8xZhImg",
    "instagram_reel_url": "https://www.instagram.com/reel/DhHRe_AIREy/?lqvp=MWxkN2o2ZzRlbWt1cQ==",
    "interview_qa": [
      {
        "question": "Which check accepts exactly 18 and all higher ages?",
        "answer": "age >= 18. The rule includes 18. Test 17, 18 and 19 to confirm False, True and True."
      },
      {
        "question": "What does 1 <= 3 < 5 return?",
        "answer": "True. Both comparisons pass. A chain checks adjacent values and evaluates the middle expression only once."
      },
      {
        "question": "How does Python handle \"7\" > 3?",
        "answer": "TypeError. Ordering a string and an integer directly is unsupported. Use int(\"7\") > 3 for numeric order."
      },
      {
        "question": "Can a comparison change a variable?",
        "answer": "A simple numeric comparison reads the values. In score = 40 followed by score == 50 the answer is False and score remains 40."
      }
    ],
    "study_notes": "Store a value or ask a question?\nscore = 40 ante score ki 40 assign chestham. score == 40 ante score nijanga 40 aa ani adugutham. Answer True leda False. Check chesinappudu score maaradu.\n\nSix ways to compare\nRendu values okate ayithe == True, veru ayithe != True. Kanna ekkuva ante >, thakkuva ante <. Kanisam 40 ante 40 kuda count avvali kabatti >= vaadali.\n\nCheck the type before the value\ninput() tho vachina \"10\" text. \"10\" ni \"2\" tho compare chesthe modati characters chustundi. Numbers ga polchaalante mundu int() tho maarchandi.",
    "learning_objectives": [
      "Use = to assign and == to compare.",
      "Use >= or <= when equality is allowed.",
      "Convert input to numbers before comparing scores."
    ],
    "coding_examples": [
      {
        "title": "Compare a range",
        "code": "score = 88\nprint(0 <= score <= 100)",
        "output": "True"
      }
    ]
  },
  {
    "topic_id": "day-11",
    "youtube_short_url": "https://youtube.com/shorts/3RZ-HK9mPCA?si=YNsE-a1V_kAqLpA-",
    "instagram_reel_url": "https://www.instagram.com/reel/DhKHDtCoIIs/?lqvp=bno5N3Jmajh3Mmxs",
    "description": "Combine multiple conditions cleanly using and, or, and not with short-circuit evaluation.",
    "summary": "A comparison answers one question. A logical operator lets you use that answer in another decision. With Boolean inputs, and gives True only when both sides are True. If either requirement fails, the combined rule fails.",
    "key_takeaways": [
      "Use and when both checks must pass.",
      "Use or when at least one check must pass.",
      "Use not to reverse a truth value.",
      "Short-circuiting can skip the second check."
    ],
    "code_snippet": {
      "title": "A student needs a pass mark and enough attendance. Is one enough?",
      "code": "passed = 60 >= 40\nregular = 70 >= 75\nprint(passed and regular)\nprint(passed or regular)\nprint(not regular)",
      "output": "False\nTrue\nTrue"
    },
    "pdf_url": "/notes/PythonMama_Day11.pdf",
    "lesson_explanation": "A comparison answers one question. A logical operator lets you use that answer in another decision. With Boolean inputs, and gives True only when both sides are True. If either requirement fails, the combined rule fails.\n\nWith Boolean inputs, or gives True if either side is True, including when both are True. Use not to reverse the truth of a condition. If blocked is False, then not blocked is True. The original value stays unchanged.\n\nPython checks the left operand first. False and anything stops at False. True or anything stops at True. In n != 0 and 10 / n > 2 the first test prevents division when n is zero. This is called short-circuit evaluation.",
    "interview_qa": [
      {
        "question": "What happens in False and (5 / 0 > 1)?",
        "answer": "It returns False. The left side already decides the result. Python skips the division entirely."
      },
      {
        "question": "What does 0 or 7 return?",
        "answer": "7. Zero is falsy. The or operator returns the second operand itself. Logical and and or can return values other than Booleans."
      },
      {
        "question": "How is True or False and False grouped?",
        "answer": "True or (False and False). The operator and binds more tightly than or. The first True then short-circuits the whole right side."
      },
      {
        "question": "Does not always return a Boolean?",
        "answer": "Yes. For example, not 0 gives True and not \"False\" gives False because that string contains characters."
      }
    ],
    "study_notes": "Combine conditions with and\nPass mark vachinda anedi oka check. Attendance saripoyinda anedi inko check. Rendu correct ayithene and result True. Okkati fail ayina result False.\n\nAllow alternatives or reverse a test\nOkkati correct ayina chaalu ante or vaadandi. Rendu correct ayina True ne. not valla result reverse avuthundi. blocked False ayithe not blocked True. Original value maaradu.\n\nStop as soon as the answer is known\nMundu left side chustundi. and lo modatidi False ayina, or lo modatidi True ayina next check avasaram ledu. n zero ayithe mundu check fail ayyi division skip avuthundi.",
    "learning_objectives": [
      "Use and when both checks must pass.",
      "Use or when at least one check must pass.",
      "Use not to reverse a truth value.",
      "Short-circuiting can skip the second check."
    ],
    "coding_examples": [
      {
        "title": "Guard against division by zero",
        "code": "n = 0\nprint(n != 0 and 10 / n > 2)",
        "output": "False"
      }
    ]
  }
];
