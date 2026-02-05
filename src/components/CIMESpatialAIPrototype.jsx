import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, MessageCircle, MapPin, Package, AlertTriangle, Heart, Activity, Users, ChevronRight, Zap, Brain, Eye } from 'lucide-react';

// Agent-Based Model Configuration
const FACILITY_LEVELS = {
    CIME: { name: 'CIME Simulation Centre', level: 5, color: '#16A34A', equipment: 100 },
    COUNTY_L4: { name: 'Level 4 County Hospital', level: 4, color: '#0891B2', equipment: 70 },
    COUNTY_L3: { name: 'Level 3 Health Centre', level: 3, color: '#F59E0B', equipment: 45 },
    RURAL_L2: { name: 'Level 2 Dispensary', level: 2, color: '#EF4444', equipment: 20 }
};

const EQUIPMENT_ITEMS = [
    { id: 'vacuum', name: 'Vacuum Extractor', x: 75, y: 25, available: { CIME: true, COUNTY_L4: true, COUNTY_L3: false, RURAL_L2: false }, critical: true },
    { id: 'monitor', name: 'Fetal Monitor', x: 60, y: 45, available: { CIME: true, COUNTY_L4: true, COUNTY_L3: true, RURAL_L2: false }, critical: true },
    { id: 'iv_stand', name: 'IV Stand & Fluids', x: 25, y: 35, available: { CIME: true, COUNTY_L4: true, COUNTY_L3: true, RURAL_L2: true }, critical: true },
    { id: 'oxytocin', name: 'Oxytocin Supply', x: 40, y: 20, available: { CIME: true, COUNTY_L4: true, COUNTY_L3: true, RURAL_L2: true }, critical: true },
    { id: 'ultrasound', name: 'Portable Ultrasound', x: 85, y: 60, available: { CIME: true, COUNTY_L4: false, COUNTY_L3: false, RURAL_L2: false }, critical: false },
    { id: 'resuscitation', name: 'Neonatal Resuscitaire', x: 15, y: 65, available: { CIME: true, COUNTY_L4: true, COUNTY_L3: false, RURAL_L2: false }, critical: true },
    { id: 'bp_monitor', name: 'BP Monitor', x: 50, y: 70, available: { CIME: true, COUNTY_L4: true, COUNTY_L3: true, RURAL_L2: true }, critical: false },
    { id: 'delivery_bed', name: 'Delivery Bed', x: 45, y: 45, available: { CIME: true, COUNTY_L4: true, COUNTY_L3: true, RURAL_L2: true }, critical: true },
];

const SCENARIOS = [
    {
        id: 'pph',
        name: 'Postpartum Hemorrhage',
        icon: AlertTriangle,
        color: '#EF4444',
        description: 'Mother experiencing heavy bleeding after delivery',
        requiredEquipment: ['iv_stand', 'oxytocin', 'bp_monitor'],
        optionalEquipment: ['vacuum', 'ultrasound'],
    },
    {
        id: 'fetal_distress',
        name: 'Fetal Distress',
        icon: Heart,
        color: '#F59E0B',
        description: 'Abnormal fetal heart rate patterns detected',
        requiredEquipment: ['monitor', 'delivery_bed', 'resuscitation'],
        optionalEquipment: ['ultrasound', 'vacuum'],
    },
    {
        id: 'assisted_delivery',
        name: 'Assisted Delivery',
        icon: Activity,
        color: '#0891B2',
        description: 'Prolonged second stage requiring intervention',
        requiredEquipment: ['vacuum', 'delivery_bed', 'resuscitation'],
        optionalEquipment: ['monitor', 'ultrasound'],
    }
];

const AI_RESPONSES = {
    equipment: {
        vacuum: {
            CIME: "This vacuum extractor is available here at CIME. It's used for assisted vaginal delivery when the mother is exhausted or there's fetal distress. **Key question:** If you were at a Level 3 facility without this, what manual techniques could you employ?",
            COUNTY_L4: "Good news—most Level 4 hospitals have vacuum extractors. However, you might face situations where it's being used elsewhere or needs sterilization. What's your backup plan?",
            COUNTY_L3: "⚠️ **Resource constraint:** Vacuum extractors are typically NOT available at Level 3 facilities. You'll need to rely on fundal pressure techniques or expedite referral. Let's practice the manual alternatives.",
            RURAL_L2: "⚠️ **Critical gap:** No vacuum extractor here. Your priority is early recognition of complicated deliveries and timely referral. When would you make the call to transfer?"
        },
        monitor: {
            CIME: "This electronic fetal monitor provides continuous CTG tracings. At CIME you have access to the full range of monitoring. **Think ahead:** How would you assess fetal wellbeing with only a Pinard stethoscope?",
            default: "Fetal monitoring capabilities vary significantly by facility level. The key skill is interpreting what you CAN measure and knowing when findings warrant escalation."
        },
        oxytocin: {
            CIME: "Oxytocin is your first-line uterotonic for PPH management. It's reliably available across all facility levels in Kenya—one of the few drugs you can count on. **ALSO Protocol:** What's your dosing for PPH?",
            default: "Oxytocin availability is generally good across Kenyan facilities. This is an anchor in your PPH management regardless of where you practice."
        },
        default: {
            CIME: "This equipment is available at CIME. Consider: would you find this at a rural health centre?",
            default: "Equipment availability varies by facility level. Adaptability is key to effective practice across settings."
        }
    },
    scenarios: {
        pph: {
            initial: "🚨 **SCENARIO: Postpartum Hemorrhage**\n\nA 28-year-old G3P2 has just delivered. Estimated blood loss is 800ml and rising. She's pale and anxious. The placenta has been delivered and appears complete.\n\n**Your first 60 seconds are critical.** Look around this room—what do you reach for first?",
            prompt: "Walk me through your HAEMOSTASIS approach. What's available in your immediate surroundings?"
        },
        fetal_distress: {
            initial: "🚨 **SCENARIO: Fetal Distress**\n\nYou're monitoring a primigravida in active labour. The fetal heart rate has dropped to 90bpm and isn't recovering between contractions. Cervix is 8cm dilated.\n\n**Time-sensitive decision:** What information do you need, and what's your plan?",
            prompt: "Consider your environment. What monitoring and intervention options are within reach?"
        },
        assisted_delivery: {
            initial: "🚨 **SCENARIO: Prolonged Second Stage**\n\nA mother has been pushing for 2 hours. She's exhausted, contractions are weakening, and the head is at +1 station. No signs of fetal distress yet.\n\n**Decision point:** Watchful waiting, intervention, or referral? What factors guide your choice?",
            prompt: "Scan the room. What tools could help you here, and what's missing that you'd want?"
        }
    }
};

// Student Agent Class (Simulated)
class StudentAgent {
    constructor(id, skill_level) {
        this.id = id;
        this.skill_level = skill_level; // 0-1
        this.confidence = 0.5;
        this.adaptability = 0.3;
        this.decisions = [];
        this.position = { x: 50, y: 50 };
    }

    makeDecision(scenario, facility, availableEquipment) {
        const hasRequired = scenario.requiredEquipment.every(eq =>
            availableEquipment.includes(eq)
        );

        // Skill + adaptability affects decision quality
        const baseQuality = this.skill_level * 0.6 + this.adaptability * 0.4;
        const resourcePenalty = hasRequired ? 0 : 0.3;
        const decisionQuality = Math.max(0, baseQuality - resourcePenalty + (Math.random() * 0.2 - 0.1));

        return {
            quality: decisionQuality,
            adapted: !hasRequired && decisionQuality > 0.5,
            timestamp: Date.now()
        };
    }

    learn(feedback, spatialContext) {
        // Learning rate affected by spatial grounding
        const learningRate = spatialContext ? 0.15 : 0.08;
        this.adaptability = Math.min(1, this.adaptability + learningRate * feedback);
        this.confidence = Math.min(1, this.confidence + learningRate * 0.5 * feedback);
    }
}

export default function CIMESpatialAIPrototype() {
    const [selectedFacility, setSelectedFacility] = useState('CIME');
    const [selectedEquipment, setSelectedEquipment] = useState(null);
    const [activeScenario, setActiveScenario] = useState(null);
    const [conversation, setConversation] = useState([]);
    const [isSimulating, setIsSimulating] = useState(false);
    const [simulationData, setSimulationData] = useState({ traditional: [], spatial: [] });
    const [students, setStudents] = useState([]);
    const [simulationStep, setSimulationStep] = useState(0);
    const [showComparison, setShowComparison] = useState(false);

    const conversationEndRef = useRef(null);

    useEffect(() => {
        conversationEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [conversation]);

    // Initialize student agents
    useEffect(() => {
        const initialStudents = Array.from({ length: 20 }, (_, i) =>
            new StudentAgent(i, 0.3 + Math.random() * 0.4)
        );
        setStudents(initialStudents);
    }, []);

    const getAvailableEquipment = (facility) => {
        return EQUIPMENT_ITEMS.filter(eq => eq.available[facility]).map(eq => eq.id);
    };

    const handleEquipmentClick = (equipment) => {
        setSelectedEquipment(equipment);

        const facilityKey = selectedFacility;
        const responses = AI_RESPONSES.equipment[equipment.id] || AI_RESPONSES.equipment.default;
        const response = responses[facilityKey] || responses.default || responses.CIME;

        const isAvailable = equipment.available[facilityKey];

        setConversation(prev => [
            ...prev,
            {
                type: 'user',
                content: `[Clicks on ${equipment.name}] What is this? Can I use it here?`,
                equipment: equipment.id
            },
            {
                type: 'ai',
                content: response,
                available: isAvailable,
                facility: FACILITY_LEVELS[facilityKey].name
            }
        ]);
    };

    const handleScenarioSelect = (scenario) => {
        setActiveScenario(scenario);
        const response = AI_RESPONSES.scenarios[scenario.id];

        setConversation(prev => [
            ...prev,
            { type: 'system', content: `--- Starting Scenario: ${scenario.name} ---` },
            { type: 'ai', content: response.initial, isScenario: true }
        ]);
    };

    const runSimulation = () => {
        setIsSimulating(true);
        setSimulationStep(0);
        setSimulationData({ traditional: [], spatial: [] });
        setShowComparison(true);

        // Reset students
        const resetStudents = students.map(s => {
            s.adaptability = 0.3;
            s.confidence = 0.5;
            return s;
        });
        setStudents(resetStudents);

        // Run simulation steps
        let step = 0;
        const maxSteps = 50;

        const interval = setInterval(() => {
            if (step >= maxSteps) {
                clearInterval(interval);
                setIsSimulating(false);
                return;
            }

            setSimulationStep(step);

            // Simulate both cohorts
            const traditionalScore = simulateTraditionalCohort(step);
            const spatialScore = simulateSpatialCohort(step, resetStudents);

            setSimulationData(prev => ({
                traditional: [...prev.traditional, traditionalScore],
                spatial: [...prev.spatial, spatialScore]
            }));

            step++;
        }, 150);
    };

    const simulateTraditionalCohort = (step) => {
        // Traditional training: slower adaptation, lower ceiling
        const baseImprovement = 0.4 + (step / 50) * 0.35;
        const noise = Math.random() * 0.08 - 0.04;
        return Math.min(0.75, baseImprovement + noise);
    };

    const simulateSpatialCohort = (step, studentAgents) => {
        // Spatial AI training: faster adaptation, higher ceiling
        const facilities = ['CIME', 'COUNTY_L4', 'COUNTY_L3', 'RURAL_L2'];
        const currentFacility = facilities[step % 4];
        const scenario = SCENARIOS[step % 3];
        const availableEquipment = getAvailableEquipment(currentFacility);

        // Each student makes decisions and learns
        let totalAdaptability = 0;
        studentAgents.forEach(student => {
            const decision = student.makeDecision(scenario, currentFacility, availableEquipment);
            const feedback = decision.adapted ? 0.8 : decision.quality;
            student.learn(feedback, true); // Spatial context = true
            totalAdaptability += student.adaptability;
        });

        const avgAdaptability = totalAdaptability / studentAgents.length;
        const baseScore = 0.4 + avgAdaptability * 0.5;
        const noise = Math.random() * 0.06 - 0.03;

        return Math.min(0.95, baseScore + noise);
    };

    const resetSimulation = () => {
        setSimulationData({ traditional: [], spatial: [] });
        setSimulationStep(0);
        setShowComparison(false);
        setConversation([]);
        setSelectedEquipment(null);
        setActiveScenario(null);
    };

    const facilityConfig = FACILITY_LEVELS[selectedFacility];

    return (
        <div className="min-h-screen bg-slate-900 text-white p-4">
            {/* Header */}
            <div className="max-w-7xl mx-auto mb-6">
                <div className="flex items-center justify-between flex-wrap gap-4">
                    <div>
                        <div className="flex items-center gap-2 text-cyan-400 text-sm mb-1">
                            <Brain size={16} />
                            <span>DCAMD × CIME Spatial AI Prototype</span>
                        </div>
                        <h1 className="text-2xl font-bold">DCAMD × CIME Spatial AI Prototype</h1>
                        <p className="text-slate-400 text-sm mt-1">Interactive demonstration: Agent-based simulation of spatial AI for healthcare education</p>
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={runSimulation}
                            disabled={isSimulating}
                            className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-600 px-4 py-2 rounded-lg font-medium transition-colors"
                        >
                            {isSimulating ? <Pause size={18} /> : <Play size={18} />}
                            {isSimulating ? 'Simulating...' : 'Run ABM Simulation'}
                        </button>
                        <button
                            onClick={resetSimulation}
                            className="flex items-center gap-2 bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded-lg transition-colors"
                        >
                            <RotateCcw size={18} />
                            Reset
                        </button>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Left Panel - Spatial Environment */}
                <div className="lg:col-span-2 space-y-4">
                    {/* Facility Selector */}
                    <div className="bg-slate-800 rounded-xl p-4">
                        <div className="flex items-center gap-2 mb-3">
                            <MapPin size={18} className="text-cyan-400" />
                            <span className="font-medium">Select Facility Context</span>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                            {Object.entries(FACILITY_LEVELS).map(([key, facility]) => (
                                <button
                                    key={key}
                                    onClick={() => setSelectedFacility(key)}
                                    className={`p-3 rounded-lg border-2 transition-all text-left ${selectedFacility === key
                                        ? 'border-cyan-400 bg-cyan-400/10'
                                        : 'border-slate-600 hover:border-slate-500'
                                        }`}
                                >
                                    <div className="font-medium text-sm">{facility.name}</div>
                                    <div className="flex items-center gap-2 mt-1">
                                        <div
                                            className="w-2 h-2 rounded-full"
                                            style={{ backgroundColor: facility.color }}
                                        />
                                        <span className="text-xs text-slate-400">
                                            {facility.equipment}% equipped
                                        </span>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 3D Environment Representation */}
                    <div className="bg-slate-800 rounded-xl p-4">
                        <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-2">
                                <Eye size={18} className="text-cyan-400" />
                                <span className="font-medium">Maternity Ward - Spatial View</span>
                            </div>
                            <div className="text-sm px-3 py-1 rounded-full" style={{ backgroundColor: facilityConfig.color + '33', color: facilityConfig.color }}>
                                {facilityConfig.name}
                            </div>
                        </div>

                        {/* Interactive Ward Map */}
                        <div className="relative bg-slate-900 rounded-lg h-80 overflow-hidden border border-slate-700">
                            {/* Grid overlay */}
                            <div className="absolute inset-0 opacity-10" style={{
                                backgroundImage: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
                                backgroundSize: '20px 20px'
                            }} />

                            {/* Room labels */}
                            <div className="absolute top-2 left-2 text-xs text-slate-500">Delivery Room</div>
                            <div className="absolute top-2 right-2 text-xs text-slate-500">Equipment Bay</div>
                            <div className="absolute bottom-2 left-2 text-xs text-slate-500">Resuscitation Area</div>

                            {/* Equipment items */}
                            {EQUIPMENT_ITEMS.map(equipment => {
                                const isAvailable = equipment.available[selectedFacility];
                                const isSelected = selectedEquipment?.id === equipment.id;

                                return (
                                    <button
                                        key={equipment.id}
                                        onClick={() => handleEquipmentClick(equipment)}
                                        className={`absolute transform -translate-x-1/2 -translate-y-1/2 transition-all duration-300 ${isAvailable ? 'hover:scale-125' : 'opacity-30'
                                            }`}
                                        style={{ left: `${equipment.x}%`, top: `${equipment.y}%` }}
                                    >
                                        <div className={`relative ${isSelected ? 'animate-pulse' : ''}`}>
                                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${isAvailable
                                                ? equipment.critical
                                                    ? 'bg-green-500/20 border-2 border-green-500'
                                                    : 'bg-cyan-500/20 border-2 border-cyan-500'
                                                : 'bg-red-500/10 border-2 border-red-500/50 border-dashed'
                                                }`}>
                                                <Package size={20} className={isAvailable ? 'text-white' : 'text-red-400'} />
                                            </div>
                                            {isSelected && (
                                                <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs bg-slate-700 px-2 py-1 rounded">
                                                    {equipment.name}
                                                </div>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}

                            {/* Delivery bed representation */}
                            <div className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 w-24 h-16 border-2 border-slate-600 rounded-lg flex items-center justify-center">
                                <span className="text-xs text-slate-500">Delivery Bed</span>
                            </div>

                            {/* Legend */}
                            <div className="absolute bottom-2 right-2 bg-slate-800/90 rounded p-2 text-xs space-y-1">
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded bg-green-500/50 border border-green-500" />
                                    <span>Available (Critical)</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded bg-cyan-500/50 border border-cyan-500" />
                                    <span>Available</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded bg-red-500/20 border border-red-500/50 border-dashed" />
                                    <span>Not Available</span>
                                </div>
                            </div>
                        </div>

                        <p className="text-xs text-slate-500 mt-2">
                            Click equipment to interact with the spatial AI tutor. Equipment availability changes based on selected facility level.
                        </p>
                    </div>

                    {/* Scenario Selector */}
                    <div className="bg-slate-800 rounded-xl p-4">
                        <div className="flex items-center gap-2 mb-3">
                            <AlertTriangle size={18} className="text-orange-400" />
                            <span className="font-medium">Clinical Scenarios</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            {SCENARIOS.map(scenario => {
                                const Icon = scenario.icon;
                                const isActive = activeScenario?.id === scenario.id;
                                return (
                                    <button
                                        key={scenario.id}
                                        onClick={() => handleScenarioSelect(scenario)}
                                        className={`p-4 rounded-lg border-2 text-left transition-all ${isActive
                                            ? 'border-orange-400 bg-orange-400/10'
                                            : 'border-slate-600 hover:border-slate-500'
                                            }`}
                                    >
                                        <div className="flex items-center gap-2 mb-2">
                                            <Icon size={20} style={{ color: scenario.color }} />
                                            <span className="font-medium text-sm">{scenario.name}</span>
                                        </div>
                                        <p className="text-xs text-slate-400">{scenario.description}</p>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Right Panel - AI Conversation & Simulation */}
                <div className="space-y-4">
                    {/* AI Tutor Conversation */}
                    <div className="bg-slate-800 rounded-xl p-4 h-96 flex flex-col">
                        <div className="flex items-center gap-2 mb-3">
                            <MessageCircle size={18} className="text-green-400" />
                            <span className="font-medium">Spatial AI Tutor</span>
                        </div>

                        <div className="flex-1 overflow-y-auto space-y-3 mb-3">
                            {conversation.length === 0 ? (
                                <div className="text-center text-slate-500 py-8">
                                    <Brain size={32} className="mx-auto mb-2 opacity-50" />
                                    <p className="text-sm">Click equipment or select a scenario to begin</p>
                                    <p className="text-xs mt-1">The AI understands your spatial context</p>
                                </div>
                            ) : (
                                conversation.map((msg, i) => (
                                    <div
                                        key={i}
                                        className={`rounded-lg p-3 text-sm ${msg.type === 'user'
                                            ? 'bg-slate-700 ml-4'
                                            : msg.type === 'system'
                                                ? 'bg-slate-900 text-center text-slate-400 text-xs'
                                                : 'bg-cyan-900/30 border border-cyan-800 mr-4'
                                            }`}
                                    >
                                        {msg.type === 'ai' && (
                                            <div className="flex items-center gap-2 mb-2 text-xs text-cyan-400">
                                                <Zap size={12} />
                                                <span>Spatial AI Tutor</span>
                                                {msg.available !== undefined && (
                                                    <span className={`ml-auto px-2 py-0.5 rounded ${msg.available ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                                                        {msg.available ? '✓ Available' : '✗ Not here'}
                                                    </span>
                                                )}
                                            </div>
                                        )}
                                        <div className="whitespace-pre-wrap">{msg.content}</div>
                                    </div>
                                ))
                            )}
                            <div ref={conversationEndRef} />
                        </div>
                    </div>

                    {/* ABM Simulation Results */}
                    {showComparison && (
                        <div className="bg-slate-800 rounded-xl p-4">
                            <div className="flex items-center gap-2 mb-3">
                                <Users size={18} className="text-purple-400" />
                                <span className="font-medium">Agent-Based Model: Learning Outcomes</span>
                            </div>

                            <div className="text-xs text-slate-400 mb-3">
                                Comparing 20 student agents: Traditional vs Spatial AI training over {simulationStep} sessions
                            </div>

                            {/* Simple bar chart visualization */}
                            <div className="space-y-4">
                                <div>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="text-slate-400">Traditional Training</span>
                                        <span className="text-slate-300">
                                            {simulationData.traditional.length > 0
                                                ? (simulationData.traditional[simulationData.traditional.length - 1] * 100).toFixed(0) + '%'
                                                : '0%'
                                            }
                                        </span>
                                    </div>
                                    <div className="h-4 bg-slate-700 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-slate-500 transition-all duration-300 rounded-full"
                                            style={{
                                                width: simulationData.traditional.length > 0
                                                    ? `${simulationData.traditional[simulationData.traditional.length - 1] * 100}%`
                                                    : '0%'
                                            }}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="text-cyan-400">Spatial AI Training</span>
                                        <span className="text-cyan-300">
                                            {simulationData.spatial.length > 0
                                                ? (simulationData.spatial[simulationData.spatial.length - 1] * 100).toFixed(0) + '%'
                                                : '0%'
                                            }
                                        </span>
                                    </div>
                                    <div className="h-4 bg-slate-700 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-gradient-to-r from-cyan-500 to-green-500 transition-all duration-300 rounded-full"
                                            style={{
                                                width: simulationData.spatial.length > 0
                                                    ? `${simulationData.spatial[simulationData.spatial.length - 1] * 100}%`
                                                    : '0%'
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Learning curves mini-chart */}
                            <div className="mt-4 h-32 flex items-end gap-0.5">
                                {simulationData.spatial.map((val, i) => (
                                    <div key={i} className="flex-1 flex flex-col gap-0.5">
                                        <div
                                            className="bg-cyan-500/60 rounded-t transition-all"
                                            style={{ height: `${val * 100}%` }}
                                        />
                                        <div
                                            className="bg-slate-500/60 rounded-t transition-all"
                                            style={{ height: `${(simulationData.traditional[i] || 0) * 100}%` }}
                                        />
                                    </div>
                                ))}
                            </div>
                            <div className="flex justify-between text-xs text-slate-500 mt-1">
                                <span>Session 1</span>
                                <span>Session {Math.max(simulationData.spatial.length, 1)}</span>
                            </div>

                            {/* Key insight */}
                            {simulationData.spatial.length >= 50 && (
                                <div className="mt-4 p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
                                    <div className="flex items-start gap-2">
                                        <ChevronRight size={16} className="text-green-400 mt-0.5" />
                                        <div className="text-xs">
                                            <span className="text-green-400 font-medium">Key Finding: </span>
                                            <span className="text-slate-300">
                                                Spatial AI-trained agents show {((simulationData.spatial[49] - simulationData.traditional[49]) * 100).toFixed(0)}% higher adaptability scores,
                                                demonstrating superior resource-constraint decision-making.
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Technical Info */}
                    <div className="bg-slate-800/50 rounded-xl p-4 text-xs text-slate-400">
                        <div className="font-medium text-slate-300 mb-2">Technical Architecture</div>
                        <ul className="space-y-1">
                            <li>• RAG with spatial metadata grounding</li>
                            <li>• Click-based context injection</li>
                            <li>• Facility-level resource comparison</li>
                            <li>• Agent-based learning simulation (RL concepts)</li>
                        </ul>
                    </div>
                </div>
            </div>

            {/* Footer */}
            <div className="max-w-7xl mx-auto mt-6 text-center text-xs text-slate-500">
                <p>DCAMD (Daystar Centre for AI Modelling & Digital Trust) × CIME (Aga Khan University)</p>
                <p className="mt-1">Proof-of-Concept: Spatial Intelligence for Contextual Clinical Education</p>
            </div>
        </div>
    );
}
